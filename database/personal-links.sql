create function public.bp_personal(buyer_code text) returns jsonb language sql stable security definer set search_path=bookivo_partners,pg_catalog as $$select jsonb_build_object('code',code) from partners where code=upper(buyer_code)$$;
revoke all on function public.bp_personal(text) from public;
grant execute on function public.bp_personal(text) to authenticated,anon;
alter table bookivo_partners.payouts add column request_id uuid;
create unique index partner_payout_request on bookivo_partners.payouts(partner,request_id);
alter function public.bp_withdraw(int,text,text) set schema bookivo_partners;
revoke all on function bookivo_partners.bp_withdraw(int,text,text) from public,anon,authenticated;
create function public.bp_withdraw(amount_rupees int,method text,upi text,request_id uuid) returns uuid language plpgsql security definer set search_path=bookivo_partners,pg_catalog as $$
declare previous uuid; result uuid;begin
if request_id is null or auth.uid() is null then raise exception 'Sign in and retry';end if;
perform 1 from partners where id=auth.uid() for update;
select p.id into previous from payouts p where p.partner=auth.uid() and p.request_id=bp_withdraw.request_id;
if previous is not null then return previous;end if;
result:=bookivo_partners.bp_withdraw(amount_rupees,method,upi);
update payouts set request_id=bp_withdraw.request_id where id=result;return result;end $$;
revoke all on function public.bp_withdraw(int,text,text,uuid) from public,anon;
grant execute on function public.bp_withdraw(int,text,text,uuid) to authenticated;
