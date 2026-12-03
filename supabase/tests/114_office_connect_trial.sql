-- 114_office_connect_trial.sql — 세무사무소와 연결하면 3달 무료(migration 182, D-333)
begin;
insert into public.tax_offices (id, name, business_number, contact_email, invite_code) values
  ('b1140000-0000-0000-0000-000000000001', '연결세무', '1000001149', 'tax114@test.local', 'RGAAAAAA');

-- ① 종료일 = 가입일 + 3달 뒤 첫 세무 마감일(5일, 쉬는 날이면 앞 영업일) — 3달보다 짧지 않음
do $$
begin
  if private.trial_end_for_office('2026-12-03') <> '2027-03-05' then raise exception 'FAIL ① 12/3 %', private.trial_end_for_office('2026-12-03'); end if;
  if private.trial_end_for_office('2026-12-05') <> '2027-03-05' then raise exception 'FAIL ① 12/5'; end if;
  if private.trial_end_for_office('2026-12-06') <> '2027-04-05' then raise exception 'FAIL ① 12/6'; end if;
  if private.trial_end_for_office('2026-12-24') <> '2027-04-05' then raise exception 'FAIL ① 12/24'; end if;
  if private.trial_end_for_office('2027-02-01') <> '2027-05-04' then raise exception 'FAIL ① 2/1 어린이날 %', private.trial_end_for_office('2027-02-01'); end if;
end $$;

-- 회사: A(새 무료) · B(예전 방식) · C(결제함) · D(무료 끝남)
insert into public.companies (id, name, invite_code, business_number) values
  ('c1140000-0000-0000-0000-00000000000a', '연결A', 'RGCAAAAA', '1000001141'),
  ('c1140000-0000-0000-0000-00000000000b', '연결B', 'RGCBBBBB', '1000001142'),
  ('c1140000-0000-0000-0000-00000000000c', '연결C', 'RGCCCCCC', '1000001143'),
  ('c1140000-0000-0000-0000-00000000000d', '연결D', 'RGCDDDDD', '1000001144');
update public.companies set trial_starter_usage = false where id = 'c1140000-0000-0000-0000-00000000000b';
update public.companies set first_purchase_at = now() where id = 'c1140000-0000-0000-0000-00000000000c';
update public.companies set trial_ends_on = (now() at time zone 'Asia/Seoul')::date - 1 where id = 'c1140000-0000-0000-0000-00000000000d';
create temp table t114 as select id, trial_ends_on from public.companies where id::text like 'c1140000-%';

-- ② 이메일만 넣은 "가입 대기"(office_id 없음) = 아직 안 늘어남
insert into public.company_tax_offices (company_id, office_name, office_email) values ('c1140000-0000-0000-0000-00000000000a', '연결세무', 'tax114@test.local');
do $$
begin
  if (select referred_at from public.companies where id = 'c1140000-0000-0000-0000-00000000000a') is not null then raise exception 'FAIL ② pending extended'; end if;
  if (select trial_ends_on from public.companies where id = 'c1140000-0000-0000-0000-00000000000a') <> (select trial_ends_on from t114 where id = 'c1140000-0000-0000-0000-00000000000a') then raise exception 'FAIL ② pending end'; end if;
end $$;

-- ③ 사무소가 등록해 연결됨 → 3달 무료 + 그 사무소 기록
update public.company_tax_offices set office_id = 'b1140000-0000-0000-0000-000000000001' where company_id = 'c1140000-0000-0000-0000-00000000000a';
do $$
declare c public.companies;
begin
  select * into c from public.companies where id = 'c1140000-0000-0000-0000-00000000000a';
  if c.trial_ends_on <> private.trial_end_for_office((c.created_at at time zone 'Asia/Seoul')::date) then raise exception 'FAIL ③ end %', c.trial_ends_on; end if;
  if c.referred_office_id <> 'b1140000-0000-0000-0000-000000000001' or c.referred_at is null then raise exception 'FAIL ③ office'; end if;
  perform set_config('t.at', c.referred_at::text, true);
end $$;

-- ④ 끊었다 다시 연결해도 한 번만(종료일·시각 그대로)
update public.companies set trial_ends_on = trial_ends_on - 10 where id = 'c1140000-0000-0000-0000-00000000000a';
update public.company_tax_offices set released_at = now(), office_id = null where company_id = 'c1140000-0000-0000-0000-00000000000a';
update public.company_tax_offices set released_at = null, office_id = 'b1140000-0000-0000-0000-000000000001' where company_id = 'c1140000-0000-0000-0000-00000000000a';
do $$
begin
  if (select referred_at::text from public.companies where id = 'c1140000-0000-0000-0000-00000000000a') <> current_setting('t.at') then raise exception 'FAIL ④ twice at'; end if;
  if (select trial_ends_on from public.companies where id = 'c1140000-0000-0000-0000-00000000000a')
     <> (select private.trial_end_for_office((created_at at time zone 'Asia/Seoul')::date) - 10 from public.companies where id = 'c1140000-0000-0000-0000-00000000000a') then raise exception 'FAIL ④ twice end'; end if;
end $$;

-- ⑤ 예전 방식·결제함·무료 끝남 = 연결해도 그대로
insert into public.company_tax_offices (company_id, office_name, office_email, office_id) values
  ('c1140000-0000-0000-0000-00000000000b', '연결세무', 'tax114@test.local', 'b1140000-0000-0000-0000-000000000001'),
  ('c1140000-0000-0000-0000-00000000000c', '연결세무', 'tax114@test.local', 'b1140000-0000-0000-0000-000000000001'),
  ('c1140000-0000-0000-0000-00000000000d', '연결세무', 'tax114@test.local', 'b1140000-0000-0000-0000-000000000001');
do $$
begin
  if exists (select 1 from public.companies c join t114 t on t.id = c.id
              where c.id <> 'c1140000-0000-0000-0000-00000000000a' and (c.referred_at is not null or c.trial_ends_on is distinct from t.trial_ends_on)) then
    raise exception 'FAIL ⑤ not eligible extended';
  end if;
end $$;

select 'OK 114' as result;
rollback;
