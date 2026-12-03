-- 111_duplicate_payment.sql — 같은 결제 이중 청구 막기(migration 178, D-328)
-- 상신된 결의서와 승인번호·날짜·금액이 같으면 다른 직원이어도 duplicate_payment / 금액이 다르면 아님 /
-- 같은 결의서 안 두 장이면 둘 다 / 상대가 작성 중·반려면 아님 / 다른 회사는 상관없음 / submit_claim도 막힘
begin;
create function public._t_as111(p_uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end;
$$;
create function public._t_dup111(p_claim uuid) returns integer language sql as $$
  select coalesce(sum((select count(*) from jsonb_array_elements_text(x->'fields') f where f = 'duplicate_payment')), 0)::integer
    from jsonb_array_elements(public.check_claim_for_submit(p_claim)->'items') x
$$;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('a1110000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e1111@test.local', now()),
  ('a1110000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e2111@test.local', now()),
  ('a1110000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1111@test.local', now());
insert into public.companies (id, name, invite_code, business_number) values
  ('c1110000-0000-0000-0000-00000000000a', '중복A', 'DPAAAAAA', '1000001111'),
  ('c1110000-0000-0000-0000-00000000000b', '중복B', 'DPBBBBBB', '1000001112');
insert into public.members (id, auth_user_id, company_id, name, phone, role, status, privacy_agreed_at, approved_at) values
  ('a1111000-0000-0000-0000-000000000001', 'a1110000-0000-0000-0000-000000000001', 'c1110000-0000-0000-0000-00000000000a', 'A직원1', '01011101001', 'employee', 'approved', now(), now()),
  ('a1111000-0000-0000-0000-000000000002', 'a1110000-0000-0000-0000-000000000002', 'c1110000-0000-0000-0000-00000000000a', 'A직원2', '01011101002', 'employee', 'approved', now(), now()),
  ('a1111000-0000-0000-0000-000000000003', 'a1110000-0000-0000-0000-000000000003', 'c1110000-0000-0000-0000-00000000000b', 'B직원', '01011101003', 'employee', 'approved', now(), now());

-- 결의서: S = 직원1 상신됨 / D = 직원2 작성 중(같은 결제) / M = 직원2 작성 중(금액 다름) / T = 직원1 작성 중(한 결의서에 같은 영수증 2장) / X = 다른 회사
insert into public.expense_claims (id, company_id, member_id, title, description, category, status, current_round) values
  ('d1110000-0000-0000-0000-000000000001', 'c1110000-0000-0000-0000-00000000000a', 'a1111000-0000-0000-0000-000000000001', '[식대] 김밥', '점심', 'meal', 'submitted', 1),
  ('d1110000-0000-0000-0000-000000000002', 'c1110000-0000-0000-0000-00000000000a', 'a1111000-0000-0000-0000-000000000002', '[식대] 김밥', '점심', 'meal', 'draft', 0),
  ('d1110000-0000-0000-0000-000000000003', 'c1110000-0000-0000-0000-00000000000a', 'a1111000-0000-0000-0000-000000000002', '[식대] 김밥', '점심', 'meal', 'draft', 0),
  ('d1110000-0000-0000-0000-000000000004', 'c1110000-0000-0000-0000-00000000000a', 'a1111000-0000-0000-0000-000000000001', '[식대] 국밥', '점심', 'meal', 'draft', 0),
  ('d1110000-0000-0000-0000-000000000005', 'c1110000-0000-0000-0000-00000000000b', 'a1111000-0000-0000-0000-000000000003', '[식대] 김밥', '점심', 'meal', 'draft', 0);
insert into public.expense_items (claim_id, company_id, sort_order, category, headcount, evidence_type, payment_method, expense_date, amount, merchant_name, approval_number, receipt_path) values
  ('d1110000-0000-0000-0000-000000000001', 'c1110000-0000-0000-0000-00000000000a', 1, 'meal', 1, 'card_slip', 'personal_card', '2026-11-05', 9000, '김밥집', '30012345', 'c1110000-0000-0000-0000-00000000000a/r1.jpg'),
  ('d1110000-0000-0000-0000-000000000002', 'c1110000-0000-0000-0000-00000000000a', 1, 'meal', 1, 'card_slip', 'personal_card', '2026-11-05', 9000, '김밥집', '30012345', 'c1110000-0000-0000-0000-00000000000a/r2.jpg'),
  ('d1110000-0000-0000-0000-000000000003', 'c1110000-0000-0000-0000-00000000000a', 1, 'meal', 1, 'card_slip', 'personal_card', '2026-11-05', 9500, '김밥집', '30012345', 'c1110000-0000-0000-0000-00000000000a/r3.jpg'),
  ('d1110000-0000-0000-0000-000000000004', 'c1110000-0000-0000-0000-00000000000a', 1, 'meal', 1, 'card_slip', 'personal_card', '2026-11-06', 8000, '국밥집', '40099999', 'c1110000-0000-0000-0000-00000000000a/r4.jpg'),
  ('d1110000-0000-0000-0000-000000000004', 'c1110000-0000-0000-0000-00000000000a', 2, 'meal', 1, 'card_slip', 'personal_card', '2026-11-06', 8000, '국밥집', '40099999', 'c1110000-0000-0000-0000-00000000000a/r5.jpg'),
  ('d1110000-0000-0000-0000-000000000005', 'c1110000-0000-0000-0000-00000000000b', 1, 'meal', 1, 'card_slip', 'personal_card', '2026-11-05', 9000, '김밥집', '30012345', 'c1110000-0000-0000-0000-00000000000b/r6.jpg');

-- ① 다른 직원이 이미 상신한 결제 → 막힘 / 금액 다르면 아님
set local role authenticated;
select public._t_as111('a1110000-0000-0000-0000-000000000002');
do $$
begin
  if public._t_dup111('d1110000-0000-0000-0000-000000000002') <> 1 then raise exception 'FAIL ① same payment not blocked'; end if;
  if public._t_dup111('d1110000-0000-0000-0000-000000000003') <> 0 then raise exception 'FAIL ① other amount blocked'; end if;
  begin
    perform public.submit_claim('d1110000-0000-0000-0000-000000000002');
    raise exception 'FAIL ① submit passed';
  exception when raise_exception then
    if sqlerrm <> 'CLAIM_INCOMPLETE' then raise; end if;
  end;
end $$;
reset role;

-- ② 한 결의서 안 같은 영수증 2장 → 둘 다
set local role authenticated;
select public._t_as111('a1110000-0000-0000-0000-000000000001');
do $$
begin
  if public._t_dup111('d1110000-0000-0000-0000-000000000004') <> 2 then raise exception 'FAIL ② same claim twice'; end if;
end $$;
reset role;

-- ③ 다른 회사는 상관없음
set local role authenticated;
select public._t_as111('a1110000-0000-0000-0000-000000000003');
do $$
begin
  if public._t_dup111('d1110000-0000-0000-0000-000000000005') <> 0 then raise exception 'FAIL ③ other company'; end if;
end $$;
reset role;

-- ④ 상신했던 결의서가 반려되면(작성 중·반려끼리는 경고만) 막히지 않음
update public.expense_claims set status = 'rejected' where id = 'd1110000-0000-0000-0000-000000000001';
set local role authenticated;
select public._t_as111('a1110000-0000-0000-0000-000000000002');
do $$
begin
  if public._t_dup111('d1110000-0000-0000-0000-000000000002') <> 0 then raise exception 'FAIL ④ rejected still blocks'; end if;
end $$;
reset role;

-- ⑤ 승인·지급된 결의서도 막음
update public.expense_claims set status = 'paid' where id = 'd1110000-0000-0000-0000-000000000001';
set local role authenticated;
select public._t_as111('a1110000-0000-0000-0000-000000000002');
do $$
begin
  if public._t_dup111('d1110000-0000-0000-0000-000000000002') <> 1 then raise exception 'FAIL ⑤ paid not blocked'; end if;
end $$;
reset role;

select 'OK 111' as result;
rollback;
