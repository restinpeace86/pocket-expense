# 세무사무소 연결 3달 무료 (D-333, D-332 수정)

- 구현 일시: 2026-12-04
- 구현 대상: 결정사항 검토 E 후속(사용자 검토 — 소개 링크만으로는 거의 없는 경로, 회사가 먼저 쓰고 사무소를 연결하는 흐름에 혜택)

## 변경 사항
- `supabase/migrations/182_office_connect_trial.sql`: `trial_end_for_office` = 가입일 + 3달 뒤 첫 세무 마감일, 트리거 `company_tax_offices_connect_trial`(`private.office_connect_trial`, 연결됨이 되는 순간 한 번), `apply_office_referral` = 동의 시 연결만, 이미 연결된 대상 회사 보정(적용 전 운영 0곳). 테스트 `supabase/tests/114_office_connect_trial.sql`, 113 두 번째 적용 기대값 갱신
- `lib/admin/billing.ts`: `referred` = referred_at, `officeTrialOpen`(연결 전·무료 중)
- 요금제(`billing-view.tsx`·billing `page.tsx`), 관리자 홈(`admin-home-view.tsx`·admin `page.tsx`): "3달" 표기 + "연결하면 3달" 안내
- 관리자 [세무사무소](`admin/tax-office/page.tsx`): 맨 위 3달 안내/늘었어요, `company-tax-office-form.tsx` 안내 문구 회사 말투
- 회사 등록(`create-company/page.tsx`·`create-company-form.tsx`·`onboarding/actions.ts`), 링크 페이지(`with/[code]/page.tsx`)
- 사무소: `referral-link-card.tsx`(고객사 자료 제출 링크), `tax-office/page.tsx`(빈 목록 안내), `referral.ts`(+테스트, 자료 주는 방법 문구), `referral-notify.ts`
- 랜딩 FAQ
- E2E `.responsive/live/e2e-office-referral.mjs`(36 — 소개 링크 연결 · 연결 끔 · 회사가 직접 등록된 사무소 저장 · 가입 대기 → 사무소 등록, 화면 12장 직접 확인)

## 특이 사항
- 운영 적용 전 확인: 대상(2026-12-03 이후 가입 무료 회사) 0곳.
- 화면 확인 중 사무소 빈 목록 안내에 예전 이름 "[고객사 초대 링크]"가 남아 고침.
- 관리자 홈 안내 줄은 처음 들어올 때 뜨는 "최초 1회 설정" 창 뒤에 있음(창을 닫으면 보임) — 그대로 둠.
