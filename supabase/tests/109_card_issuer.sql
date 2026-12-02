-- 109_card_issuer.sql — 법인카드 카드사·카드 종류(migration 176, D-323)
-- 정해진 값만 / 비워 둘 수 있음(예전 카드) / 관리자는 자기 회사 카드에 넣고 바꿀 수 있음 / 다른 회사 카드는 못 바꿈
begin;
create function public._t_as109(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end;
$$;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('a1090000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'boss109@test.local', now()),
  ('a1090000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bboss109@test.local', now());
insert into public.companies (id, name, invite_code, business_number) values
  ('c1090000-0000-0000-0000-00000000000a', '카드A', 'CKAAAAAA', '1000001091'),
  ('c1090000-0000-0000-0000-00000000000b', '카드B', 'CKBBBBBB', '1000001092');
insert into public.members (id, auth_user_id, company_id, name, phone, role, status, privacy_agreed_at, approved_at) values
  ('a1091000-0000-0000-0000-000000000001', 'a1090000-0000-0000-0000-000000000001', 'c1090000-0000-0000-0000-00000000000a', 'A대표', '01010901001', 'super_admin', 'approved', now(), now()),
  ('a1091000-0000-0000-0000-000000000003', 'a1090000-0000-0000-0000-000000000003', 'c1090000-0000-0000-0000-00000000000b', 'B대표', '01010901003', 'super_admin', 'approved', now(), now());

do $$
begin
  -- ① 정해진 값이 아니면 막힘
  begin
    insert into public.corporate_cards (company_id, nickname, last4, issuer) values ('c1090000-0000-0000-0000-00000000000a', '잘못', '1111', 'visa');
    raise exception 'FAIL ① bad issuer allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.corporate_cards (company_id, nickname, last4, card_kind) values ('c1090000-0000-0000-0000-00000000000a', '잘못', '1112', 'personal');
    raise exception 'FAIL ① bad kind allowed';
  exception when check_violation then null;
  end;
  -- ② 비워 둘 수 있음(예전 카드)
  insert into public.corporate_cards (company_id, nickname, last4) values ('c1090000-0000-0000-0000-00000000000a', '예전', '2222');
end $$;

set local role authenticated;
select public._t_as109('a1090000-0000-0000-0000-000000000001');
-- ③ 관리자: 자기 회사 카드 넣기·바꾸기
insert into public.corporate_cards (company_id, nickname, last4, issuer, card_kind) values ('c1090000-0000-0000-0000-00000000000a', '대표카드', '3333', 'shinhan', 'business');
update public.corporate_cards set issuer = 'kb', card_kind = 'corporate' where last4 = '2222';
do $$
begin
  if (select count(*) from public.corporate_cards where issuer is not null) <> 2 then raise exception 'FAIL ③ admin insert/update'; end if;
end $$;
reset role;

set local role authenticated;
select public._t_as109('a1090000-0000-0000-0000-000000000003');
-- ④ 다른 회사 관리자: A 카드가 안 보이고 못 바꿈
update public.corporate_cards set issuer = 'nh' where company_id = 'c1090000-0000-0000-0000-00000000000a';
do $$
begin
  if exists (select 1 from public.corporate_cards where company_id = 'c1090000-0000-0000-0000-00000000000a') then raise exception 'FAIL ④ other company sees cards'; end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.corporate_cards where issuer = 'nh') then raise exception 'FAIL ④ other company changed card'; end if;
end $$;

select 'card issuer ok' as result;
rollback;
