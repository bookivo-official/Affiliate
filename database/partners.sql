create schema bookivo_partners;
revoke all on schema bookivo_partners from public,anon,authenticated;
set local search_path=bookivo_partners,public,pg_catalog;
create table partners(id uuid primary key references auth.users(id), code text unique not null, joined timestamptz not null default now());
create table boosts(code text primary key, rate int not null check(rate between 21 and 40), claimed uuid references partners, claimed_at timestamptz);
create table links(id uuid primary key default gen_random_uuid(),partner uuid references partners not null,book text not null references public.bv_books(id),label text not null,created timestamptz default now(),terms text not null);
create index on links(partner);
create table visits(link uuid references links,day date, clicks int not null,primary key(link,day));
create table sales(id uuid primary key,partner uuid not null references partners,paid timestamptz not null,basis int not null,rate int not null,earned int not null,items jsonb not null);
create index on sales(partner,paid);
create table payouts(id uuid primary key default gen_random_uuid(),partner uuid references partners not null,amount int not null check(amount>0),method text not null,destination text,phone text not null,created timestamptz default now(),state text not null default 'Requested',reference text);
create index on payouts(partner,state);
create function bookivo_partners.sync(who uuid) returns void language plpgsql set search_path=bookivo_partners,pg_catalog as $$
declare p partners; r record; n int; pct int;
begin
select * into strict p from partners where id=who for update;
select count(*) into n from sales where partner=who;
for r in select o.id,o.paid_at,sum(i.price)::int basis,jsonb_agg(jsonb_build_object('title',b.title,'price',i.price) order by b.id) items
from public.bv_orders o join public.bv_order_items i on i.order_id=o.id join public.bv_books b on b.id=i.book_id
where o.status='paid' and upper(o.coupon)=p.code and o.created_at>=p.joined and i.price>8000 and not exists(select from sales s where s.id=o.id)
group by o.id,o.paid_at order by o.paid_at,o.id loop
select case when n>=20 then 40 else greatest(20,coalesce(max(rate),20)) end into pct from boosts where claimed=who and claimed_at<=r.paid_at;
insert into sales values(r.id,who,r.paid_at,r.basis,pct,ceil(r.basis::numeric*pct/10000),r.items); n:=n+1;
end loop; end $$;
create function bookivo_partners.wallet(who uuid) returns jsonb language sql stable set search_path=bookivo_partners,pg_catalog as $$
with s as(select coalesce(sum(earned),0) total,coalesce(sum(earned) filter(where paid>now()-interval '7 days'),0) pending from sales where partner=who),
p as(select coalesce(sum(amount) filter(where state='Requested'),0) reserved,coalesce(sum(amount) filter(where state='Paid'),0) paid from payouts where partner=who)
select jsonb_build_object('total',total,'pending',pending,'available',total-pending-reserved-paid,'reserved',reserved,'paid',paid) from s,p $$;
create function public.bp_portal(action text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare who uuid:=auth.uid(); p partners; l links; k text; count_sales int; pct int;
begin
if who is null then raise exception 'Sign in to continue'; end if;
select * into p from partners where id=who;
if action='join' and p.id is null then
if args->>'terms' is distinct from 'v1' then raise exception 'Accept the partner terms'; end if;
perform pg_advisory_xact_lock(7345201);
select * into p from partners where id=who;
if p.id is null then
select 'BOOKIVO'||lpad(n::text,4,'0') into k from generate_series(0,9999)n where not exists(select from partners where code='BOOKIVO'||lpad(n::text,4,'0')) and not exists(select from public.bv_offers where code='BOOKIVO'||lpad(n::text,4,'0')) order by random() limit 1;
if k is null then raise exception 'Partner code capacity reached';end if;
insert into partners(id,code) values(who,k) returning * into p;end if;end if;
if p.id is null then return jsonb_build_object('joined',false,'reader',exists(select from public.bv_profiles where id=who)); end if;
perform bookivo_partners.sync(who);
if action='link' then
if args->>'terms' is distinct from 'v1' or not exists(select from public.bv_books where id=args->>'book' and active and price_paise>8000) then raise exception 'Choose an eligible ebook and accept the terms';end if;
if trim(coalesce(args->>'boost',''))<>'' then
update boosts set claimed=who,claimed_at=now() where code=upper(trim(args->>'boost')) and claimed is null;
if not found then raise exception 'Boost is invalid or already used';end if;end if;
insert into links(partner,book,label,terms) values(who,args->>'book',left(trim(coalesce(args->>'label','')),60),'v1') returning * into l;
elsif action='preview' then select rate into pct from boosts where code=upper(trim(args->>'boost')) and claimed is null;
if pct is null then raise exception 'Boost is invalid or already used';end if;return to_jsonb(pct);
end if;
select count(*) into count_sales from sales where partner=who;
return jsonb_build_object('joined',true,'code',p.code,'count',count_sales,'rate',case when count_sales>=20 then 40 else greatest(20,(select max(rate) from boosts where claimed=who)) end,
'wallet',wallet(who),'books',(select jsonb_agg(jsonb_build_object('id',id,'title',title,'price',price_paise,'cover',cover)) from public.bv_books where active),
'links',coalesce((select jsonb_agg(to_jsonb(x) order by created desc) from links x where partner=who),'[]'),
'sales',coalesce((select jsonb_agg(to_jsonb(x) order by paid desc) from sales x where partner=who),'[]'),
'visits',coalesce((select jsonb_agg(to_jsonb(v)) from visits v join links z on z.id=v.link where z.partner=who and day>=current_date-30),'[]'),
'payouts',coalesce((select jsonb_agg(to_jsonb(x) order by created desc) from payouts x where partner=who),'[]'));end $$;
create function public.bp_visit(link_id uuid) returns jsonb language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare l links;begin select * into strict l from links where id=link_id;
insert into visits values(l.id,(now() at time zone 'Asia/Kolkata')::date,1) on conflict(link,day) do update set clicks=visits.clicks+1;
return (select jsonb_build_object('code',p.code,'slug',b.slug,'title',b.title) from partners p,public.bv_books b where p.id=l.partner and b.id=l.book and b.active);end $$;
create function public.bp_withdraw(amount_rupees int,method text,upi text) returns uuid language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare who uuid:=auth.uid();tel text;result uuid;
begin select phone into tel from auth.users where id=who and phone_confirmed_at is not null;
if nullif(tel,'') is null then raise exception 'Verify your mobile number first';end if;
perform sync(who);
if amount_rupees is null or amount_rupees<1 or amount_rupees>(wallet(who)->>'available')::int then raise exception 'Insufficient available earnings';end if;
if method='UPI' then if amount_rupees<500 or coalesce(upi,'') !~ '^[A-Za-z0-9._-]{2,128}@[A-Za-z]{2,64}$' then raise exception 'Enter a valid UPI ID and at least ₹500';end if;
elsif method is null or method not in ('Amazon','Google Play') or amount_rupees not in (100,250,500,1000) then raise exception 'Invalid gift card amount';end if;
insert into payouts(partner,amount,method,destination,phone) values(who,amount_rupees,method,case when method='UPI' then upi end,tel) returning id into result;return result;end $$;
create function public.bp_admin(session_token text,action text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare who uuid; k text; pct int;
begin if not exists(select from public.bv_admin_sessions where hash=encode(sha256(convert_to(session_token,'UTF8')),'hex') and expires>now()) then raise exception 'Admin sign-in required';end if;
if action='boost' then pct:=(args->>'rate')::int;k:='BOOST-'||upper(replace(gen_random_uuid()::text,'-',''));insert into boosts(code,rate) values(k,pct);return to_jsonb(k);
elsif action='resolve' then if args->>'state' not in ('Paid','Declined') or length(trim(coalesce(args->>'reference','')))=0 then raise exception 'Enter a delivery reference or decline reason';end if;
update payouts set state=args->>'state',reference=left(args->>'reference',180) where id=(args->>'id')::uuid and state='Requested';if not found then raise exception 'Request already processed';end if;end if;
for who in select distinct p.id from partners p join public.bv_orders o on upper(o.coupon)=p.code and o.status='paid' and o.created_at>=p.joined where not exists(select from sales s where s.id=o.id) and exists(select from public.bv_order_items i where i.order_id=o.id and i.price>8000) order by p.id loop perform sync(who);end loop;
return jsonb_build_object('partners',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('email',u.email,'wallet',wallet(p.id))) from partners p join auth.users u on u.id=p.id),'[]'),
'sales',coalesce((select jsonb_agg(to_jsonb(s) order by paid desc) from sales s),'[]'),'payouts',coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object('email',u.email) order by x.created desc) from payouts x join auth.users u on u.id=x.partner),'[]'),
'boosts',coalesce((select jsonb_agg(to_jsonb(b)) from boosts b),'[]'));end $$;
revoke all on function public.bp_portal(text,jsonb),public.bp_withdraw(int,text,text),public.bp_admin(text,text,jsonb),public.bp_visit(uuid) from public,anon,authenticated;
grant execute on function public.bp_portal(text,jsonb),public.bp_withdraw(int,text,text) to authenticated;
grant execute on function public.bp_admin(text,text,jsonb),public.bp_visit(uuid) to anon,authenticated;

