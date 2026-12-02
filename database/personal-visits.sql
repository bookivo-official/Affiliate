create table bookivo_partners.personal_visits(partner uuid references bookivo_partners.partners,day date,clicks int not null,primary key(partner,day));
create or replace function public.bp_personal(buyer_code text) returns jsonb language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare p partners;begin select * into p from partners where code=upper(buyer_code);if not found then return null;end if;
insert into personal_visits values(p.id,(now() at time zone 'Asia/Kolkata')::date,1) on conflict(partner,day) do update set clicks=personal_visits.clicks+1;
return jsonb_build_object('code',p.code);end $$;
alter function public.bp_portal(text,jsonb) set schema bookivo_partners;
revoke all on function bookivo_partners.bp_portal(text,jsonb) from authenticated,anon,public;
create function public.bp_portal(action text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare response jsonb; begin response:=bookivo_partners.bp_portal(action,args);
if response ? 'visits' then response:=jsonb_set(response,'{visits}',(response->'visits')||coalesce((select jsonb_agg(jsonb_build_object('day',day,'clicks',clicks)) from personal_visits where partner=auth.uid() and day>=current_date-30),'[]'::jsonb));end if;
return response;end $$;
revoke all on function public.bp_portal(text,jsonb) from public,anon;
grant execute on function public.bp_portal(text,jsonb) to authenticated;
