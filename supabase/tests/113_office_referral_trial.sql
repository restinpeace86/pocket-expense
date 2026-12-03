-- 113_office_referral_trial.sql — 세무사무소 소개 3개월 무료 + 무료 기간 스타터 양(migration 181, D-332)
begin;
create function public._t_as113(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end;
$$;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('a1130000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'boss113@test.local', now()),
  ('a1130000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adm113@test.local', now()),
  ('a1130000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'old113@test.local', now()),
  ('a1130000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tax113@test.local', now());

-- 사무소: 새로 만들면 소개 코드가 생긴다
insert into public.tax_offices (id, name, business_number, contact_email, invite_code) values
  ('b1130000-0000-0000-0000-000000000001', '소개세무', '1000001139', 'tax113@test.local', 'RFAAAAAA');
insert into public.tax_office_members (office_id, auth_user_id, name, email, role, terms_agreed_at, privacy_agreed_at) values
  ('b1130000-0000-0000-0000-000000000001', 'a1130000-0000-0000-0000-000000000004', '세무대표', 'tax113@test.local', 'admin', now(), now());
select set_config('t.code', (select referral_code from public.tax_offices where id = 'b1130000-0000-0000-0000-000000000001'), true);
do $$
begin
  if current_setting('t.code') !~ '^[A-Z2-9]{8}$' then raise exception 'FAIL ① code'; end if;
end $$;

-- 새 회사 = 스타터 양(150장, 가입 지급 줄도 150), 예전 방식 회사(trial_starter_usage false)는 그대로
insert into public.companies (id, name, invite_code, business_number) values
  ('c1130000-0000-0000-0000-00000000000a', '소개회사', 'RFCAAAAA', '1000001131');
insert into public.companies (id, name, invite_code, business_number, created_at) values
  ('c1130000-0000-0000-0000-00000000000b', '오래된회사', 'RFCBBBBB', '1000001132', now() - interval '3 day');
update public.companies set trial_starter_usage = false, receipt_credits_granted = 800 where id = 'c1130000-0000-0000-0000-00000000000b';
insert into public.members (id, auth_user_id, company_id, name, phone, role, status, privacy_agreed_at, approved_at) values
  ('a1131000-0000-0000-0000-000000000001', 'a1130000-0000-0000-0000-000000000001', 'c1130000-0000-0000-0000-00000000000a', 'A대표', '01011301001', 'super_admin', 'approved', now(), now()),
  ('a1131000-0000-0000-0000-000000000002', 'a1130000-0000-0000-0000-000000000002', 'c1130000-0000-0000-0000-00000000000a', 'A관리', '01011301002', 'admin', 'approved', now(), now()),
  ('a1131000-0000-0000-0000-000000000003', 'a1130000-0000-0000-0000-000000000003', 'c1130000-0000-0000-0000-00000000000b', 'B대표', '01011301003', 'super_admin', 'approved', now(), now());
insert into public.credit_ledger (company_id, delta, reason) values ('c1130000-0000-0000-0000-00000000000a', 100, 'free_trial_grant'), ('c1130000-0000-0000-0000-00000000000b', 100, 'free_trial_grant');
do $$
begin
  if (select receipt_credits_granted from public.companies where id = 'c1130000-0000-0000-0000-00000000000a') <> 150 then raise exception 'FAIL ② new granted'; end if;
  if not (select trial_starter_usage from public.companies where id = 'c1130000-0000-0000-0000-00000000000a') then raise exception 'FAIL ② starter flag'; end if;
  if (select delta from public.credit_ledger where company_id = 'c1130000-0000-0000-0000-00000000000a' and reason = 'free_trial_grant') <> 150 then raise exception 'FAIL ② ledger new'; end if;
  if (select delta from public.credit_ledger where company_id = 'c1130000-0000-0000-0000-00000000000b' and reason = 'free_trial_grant') <> 800 then raise exception 'FAIL ② ledger old'; end if;
  if private.doc_convert_limit('c1130000-0000-0000-0000-00000000000a') <> 20 then raise exception 'FAIL ② doc limit new'; end if;
  if private.doc_convert_limit('c1130000-0000-0000-0000-00000000000b') <> 100 then raise exception 'FAIL ② doc limit old'; end if;
end $$;

-- ③ 소개 코드 이름(로그인 전), 사무소 구성원은 자기 코드
select set_config('t.code', current_setting('t.code'), true);
set local role anon;
do $$
begin
  if public.office_referral_info(current_setting('t.code')) <> '소개세무' then raise exception 'FAIL ③ info'; end if;
  if public.office_referral_info('ZZZZZZZZ') is not null then raise exception 'FAIL ③ bad code'; end if;
end $$;
reset role;
set local role authenticated;
select public._t_as113('a1130000-0000-0000-0000-000000000004');
do $$
begin
  if public.my_office_referral_code() is null then raise exception 'FAIL ③ my code'; end if;
end $$;
reset role;

do $$
declare v_start date := ((select created_at from public.companies where id = 'c1130000-0000-0000-0000-00000000000a') at time zone 'Asia/Seoul')::date;
begin
  perform set_config('t.end', private.trial_end_for_office(v_start)::text, true);
  if private.trial_end_for_office(v_start) <= private.trial_end_for(v_start) + 50 then raise exception 'FAIL ④ not ~2 months longer'; end if;
end $$;
-- ④ 관리자(최고 관리자 아님)는 못 함 → 최고 관리자가 적용·연결 → 무료 종료일 3번 마감 · 연결 · 두 번은 안 됨
set local role authenticated;
select public._t_as113('a1130000-0000-0000-0000-000000000002');
do $$
begin
  begin
    perform public.apply_office_referral(current_setting('t.code'), true);
    raise exception 'FAIL ④ admin applied';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
select public._t_as113('a1130000-0000-0000-0000-000000000001');
do $$
declare r jsonb;
begin
  begin
    perform public.apply_office_referral('ZZZZZZZZ', true);
    raise exception 'FAIL ④ bad code applied';
  exception when raise_exception then
    if sqlerrm <> 'INVALID_REFERRAL_CODE' then raise; end if;
  end;
  r := public.apply_office_referral(lower(current_setting('t.code')), true);
  if not (r->>'connected')::boolean then raise exception 'FAIL ④ connected flag'; end if;
  if (select trial_ends_on from public.companies where id = 'c1130000-0000-0000-0000-00000000000a') <> current_setting('t.end')::date then raise exception 'FAIL ④ trial end'; end if;
  if (select office_id from public.company_tax_offices where company_id = 'c1130000-0000-0000-0000-00000000000a') <> 'b1130000-0000-0000-0000-000000000001' then raise exception 'FAIL ④ office link'; end if;
  -- 182(D-333): 두 번째는 이미 연결돼 있어 연결 안 함, 무료 연장도 한 번만
  r := public.apply_office_referral(current_setting('t.code'), true);
  if (r->>'connected')::boolean then raise exception 'FAIL ④ connected twice'; end if;
  if (select trial_ends_on from public.companies where id = 'c1130000-0000-0000-0000-00000000000a') <> current_setting('t.end')::date then raise exception 'FAIL ④ trial end twice'; end if;
end $$;
reset role;

-- ⑤ 만든 지 하루 넘은 회사는 안 됨
set local role authenticated;
select public._t_as113('a1130000-0000-0000-0000-000000000003');
do $$
begin
  begin
    perform public.apply_office_referral(current_setting('t.code'), false);
    raise exception 'FAIL ⑤ old company applied';
  exception when raise_exception then
    if sqlerrm <> 'REFERRAL_NOT_ALLOWED' then raise; end if;
  end;
end $$;
reset role;

-- ⑥ 매월 1일 지급: 스타터 양 무료 회사(가입한 달 다음 달부터) = 쓴 장수 + 150, 예전 회사는 그대로, 같은 달 두 번 안 함
update public.companies set receipt_credits_used = 120 where id = 'c1130000-0000-0000-0000-00000000000a';
do $$
declare d date := (date_trunc('month', (now() at time zone 'Asia/Seoul')) + interval '1 month')::date;
begin
  perform public.billing_monthly_grant(d);
  if (select receipt_credits_granted from public.companies where id = 'c1130000-0000-0000-0000-00000000000a') <> 270 then raise exception 'FAIL ⑥ trial grant'; end if;
  if (select receipt_credits_granted from public.companies where id = 'c1130000-0000-0000-0000-00000000000b') <> 800 then raise exception 'FAIL ⑥ old untouched'; end if;
  perform public.billing_monthly_grant(d);
  if (select count(*) from public.credit_ledger where company_id = 'c1130000-0000-0000-0000-00000000000a' and reason = 'free_trial_grant') <> 2 then raise exception 'FAIL ⑥ twice'; end if;
  -- 가입한 달(이번 달 1일)에는 주지 않음
  if public.billing_monthly_grant(date_trunc('month', (now() at time zone 'Asia/Seoul'))::date) <> 0
     and (select count(*) from public.credit_ledger where company_id = 'c1130000-0000-0000-0000-00000000000a' and reason = 'free_trial_grant') <> 2 then raise exception 'FAIL ⑥ signup month'; end if;
end $$;

select 'OK 113' as result;
rollback;
