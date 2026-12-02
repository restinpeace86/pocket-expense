-- 110_card_reconcile_skip.sql — 법인카드 대조 안내 미루기·이번 달 안 보기(migration 177, D-324)
-- 관리자만 미루기·안 보기·다시 보기 / 직원은 못 함 / 다른 회사는 안 보임 / 안 보는 달은 마감 알림에서 카드 권유 빠짐(다른 회사·다른 달은 그대로)
begin;
create function public._t_as110(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end;
$$;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('a1100000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'boss110@test.local', now()),
  ('a1100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'emp110@test.local', now()),
  ('a1100000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bboss110@test.local', now());
insert into public.companies (id, name, invite_code, business_number) values
  ('c1100000-0000-0000-0000-00000000000a', '미루기A', 'SKAAAAAA', '1000001101'),
  ('c1100000-0000-0000-0000-00000000000b', '미루기B', 'SKBBBBBB', '1000001102');
insert into public.members (id, auth_user_id, company_id, name, phone, role, status, privacy_agreed_at, approved_at) values
  ('a1101000-0000-0000-0000-000000000001', 'a1100000-0000-0000-0000-000000000001', 'c1100000-0000-0000-0000-00000000000a', 'A대표', '01011001001', 'super_admin', 'approved', now(), now()),
  ('a1101000-0000-0000-0000-000000000002', 'a1100000-0000-0000-0000-000000000002', 'c1100000-0000-0000-0000-00000000000a', 'A직원', '01011001002', 'employee', 'approved', now(), now()),
  ('a1101000-0000-0000-0000-000000000003', 'a1100000-0000-0000-0000-000000000003', 'c1100000-0000-0000-0000-00000000000b', 'B대표', '01011001003', 'super_admin', 'approved', now(), now());
insert into public.corporate_cards (company_id, nickname, last4) values
  ('c1100000-0000-0000-0000-00000000000a', 'A카드', '1100'), ('c1100000-0000-0000-0000-00000000000b', 'B카드', '1101');

-- ① 직원은 못 함
set local role authenticated;
select public._t_as110('a1100000-0000-0000-0000-000000000002');
do $$
begin
  begin
    perform public.skip_card_reconcile('2026-11', null);
    raise exception 'FAIL ① employee skipped';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ② 관리자: 1주일 미루기 → 날짜 저장, 이번 달 안 보기로 바꾸기 → until null
set local role authenticated;
select public._t_as110('a1100000-0000-0000-0000-000000000001');
select public.skip_card_reconcile('2026-11', 7);
do $$
begin
  if (select until from public.card_reconcile_skips where month = '2026-11') <> (now() at time zone 'Asia/Seoul')::date + 7 then raise exception 'FAIL ② snooze date'; end if;
  begin
    perform public.skip_card_reconcile('2026-11', 40);
    raise exception 'FAIL ② 40 days allowed';
  exception when raise_exception then
    if sqlerrm <> 'INVALID_DAYS' then raise; end if;
  end;
end $$;
select public.skip_card_reconcile('2026-11', null);
do $$
begin
  if (select count(*) from public.card_reconcile_skips where month = '2026-11' and until is null) <> 1 then raise exception 'FAIL ② month skip'; end if;
end $$;
reset role;

-- ③ 다른 회사 관리자는 안 보임
set local role authenticated;
select public._t_as110('a1100000-0000-0000-0000-000000000003');
do $$
begin
  if exists (select 1 from public.card_reconcile_skips) then raise exception 'FAIL ③ other company sees skip'; end if;
  begin
    insert into public.card_reconcile_skips (company_id, month) values ('c1100000-0000-0000-0000-00000000000a', '2026-10');
    raise exception 'FAIL ③ direct insert';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ④ 마감 알림(12/3 = 11월분 3일 알림): A는 카드 권유 빠짐, B는 그대로
do $$
declare v jsonb := public.closing_admin_targets('2026-12-03');
begin
  if not exists (select 1 from jsonb_array_elements(v) e where e->>'company_id' = 'c1100000-0000-0000-0000-00000000000a' and (e->>'has_cards')::boolean = false and (e->>'card_missing')::boolean = false) then raise exception 'FAIL ④ A still nagged'; end if;
  if not exists (select 1 from jsonb_array_elements(v) e where e->>'company_id' = 'c1100000-0000-0000-0000-00000000000b' and (e->>'card_missing')::boolean = true) then raise exception 'FAIL ④ B lost nag'; end if;
end $$;

-- ⑤ 다시 보기 → 권유 돌아옴
set local role authenticated;
select public._t_as110('a1100000-0000-0000-0000-000000000001');
select public.unskip_card_reconcile('2026-11');
reset role;
do $$
declare v jsonb := public.closing_admin_targets('2026-12-03');
begin
  if not exists (select 1 from jsonb_array_elements(v) e where e->>'company_id' = 'c1100000-0000-0000-0000-00000000000a' and (e->>'card_missing')::boolean = true) then raise exception 'FAIL ⑤ unskip'; end if;
end $$;

select 'card reconcile skip ok' as result;
rollback;
