# 세무사무소 소개 3개월 무료 + 무료 기간 스타터 양 (D-332)

- 구현 일시: 2026-12-03
- 구현 대상: 결정사항 검토 E

## 변경 사항
- `supabase/migrations/181_office_referral_trial.sql`: tax_offices.referral_code(자동), companies.referred_office_id·referred_at·trial_starter_usage·trial_grant_month, company_trial_defaults·trial_grant_amount(스타터 150장), starter_trial·doc_convert_limit(서류 20건), doc_convert_begin·doc_convert_quota, billing_monthly_grant(무료 회사 매월 1일), trial_end_for_office, office_referral_info(로그인 전)·my_office_referral_code·apply_office_referral. 테스트 `supabase/tests/113_office_referral_trial.sql`, 064·093 기대값 갱신(새 회사 = 150장 / 요금제 시험 회사는 예전 방식으로 표시)
- `src/lib/tax-office/referral.ts`(+테스트)·`referral-notify.ts`, `src/app/with/[code]/page.tsx`·`start/route.ts`
- `src/components/tax-office/referral-link-card.tsx` + `src/app/tax-office/page.tsx`
- 회사 등록: `create-company/page.tsx`(쿠키 → 사무소 이름), `create-company-form.tsx`(소개 칸·연결 체크), `onboarding/actions.ts`(apply_office_referral·사무소 알림·쿠키 지움), `referral/page.tsx`(소개 회사는 추천인 단계 건너뜀)
- 문구: `lib/admin/billing.ts`·`billing-view.tsx`·`admin-home-view.tsx`·`admin/page.tsx`, `landing/faq.tsx`
- `database.types.ts` 손으로 추가
- E2E `.responsive/live/e2e-office-referral.mjs`(23, 화면 8장 직접 확인)

## 특이 사항
- 화면 확인 중 회사 등록 위 문구("첫 월말 마감까지 무료")가 소개 칸("3번까지")과 어긋나 "첫 월말 마감까지(세무사무소 소개면 3번까지)"로 고침.
- 소개 코드는 링크로만 전달(직접 입력 칸 없음).
