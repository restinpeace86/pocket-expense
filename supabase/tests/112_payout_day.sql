-- 112_payout_day.sql — 회사 정산 지급일(migration 179, D-330)
-- 관리자만 정함 / 1~28만 / null = 정하지 않음 / 다른 회사는 안 바뀜 / 변경 이력 '마감 일정 › 정산 지급일'
begin;
create function public._t_as112(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end;
$$;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('a1120000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'boss112@test.local', now()),
  ('a1120000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'emp112@test.local', now()),
  ('a1120000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bboss112@test.local', now());
insert into public.companies (id, name, invite_code, business_number) values
  ('c1120000-0000-0000-0000-00000000000a', '지급일A', 'PDAAAAAA', '1000001121'),
  ('c1120000-0000-0000-0000-00000000000b', '지급일B', 'PDBBBBBB', '1000001122');
insert into public.members (id, auth_user_id, company_id, name, phone, role, status, privacy_agreed_at, approved_at) values
  ('a1121000-0000-0000-0000-000000000001', 'a1120000-0000-0000-0000-000000000001', 'c1120000-0000-0000-0000-00000000000a', 'A대표', '01011201001', 'super_admin', 'approved', now(), now()),
  ('a1121000-0000-0000-0000-000000000002', 'a1120000-0000-0000-0000-000000000002', 'c1120000-0000-0000-0000-00000000000a', 'A직원', '01011201002', 'employee', 'approved', now(), now()),
  ('a1121000-0000-0000-0000-000000000003', 'a1120000-0000-0000-0000-000000000003', 'c1120000-0000-0000-0000-00000000000b', 'B대표', '01011201003', 'super_admin', 'approved', now(), now());

-- ① 처음 = 정하지 않음, 직원은 못 바꿈
set local role authenticated;
select public._t_as112('a1120000-0000-0000-0000-000000000002');
do $$
begin
  if (select payout_day from public.companies where id = 'c1120000-0000-0000-0000-00000000000a') is not null then raise exception 'FAIL ① default'; end if;
  begin
    perform public.set_payout_day(10);
    raise exception 'FAIL ① employee set';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ② 관리자: 10일 → 저장, 29일·0일 거절, null로 되돌림, 변경 이력 2건
set local role authenticated;
select public._t_as112('a1120000-0000-0000-0000-000000000001');
select public.set_payout_day(10);
do $$
begin
  if (select payout_day from public.companies where id = 'c1120000-0000-0000-0000-00000000000a') <> 10 then raise exception 'FAIL ② set'; end if;
  begin
    perform public.set_payout_day(29);
    raise exception 'FAIL ② 29 allowed';
  exception when raise_exception then
    if sqlerrm <> 'INVALID_DAY' then raise; end if;
  end;
  begin
    perform public.set_payout_day(0);
    raise exception 'FAIL ② 0 allowed';
  exception when raise_exception then
    if sqlerrm <> 'INVALID_DAY' then raise; end if;
  end;
end $$;
select public.set_payout_day(null);
do $$
begin
  if (select payout_day from public.companies where id = 'c1120000-0000-0000-0000-00000000000a') is not null then raise exception 'FAIL ② clear'; end if;
  if (select count(*) from public.settings_history where company_id = 'c1120000-0000-0000-0000-00000000000a' and menu = '마감 일정') <> 2 then raise exception 'FAIL ② history count'; end if;
  if not exists (select 1 from public.settings_history where company_id = 'c1120000-0000-0000-0000-00000000000a' and menu = '마감 일정'
                  and changes @> '[{"label":"정산 지급일","from":"정하지 않음","to":"매월 10일"}]'::jsonb) then raise exception 'FAIL ② history text'; end if;
end $$;
reset role;

-- ③ 다른 회사는 그대로
do $$
begin
  if (select payout_day from public.companies where id = 'c1120000-0000-0000-0000-00000000000b') is not null then raise exception 'FAIL ③ other company'; end if;
end $$;

select 'OK 112' as result;
rollback;
