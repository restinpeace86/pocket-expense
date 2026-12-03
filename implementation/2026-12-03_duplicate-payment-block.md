# 같은 결제 이중 청구 막기 (D-328)

- 구현 일시: 2026-12-03
- 구현 대상: 결정사항 검토 B-3 — 승인번호·사용일·금액이 모두 같은 결제가 이미 상신·승인·지급돼 있으면 상신 불가

## 변경 사항
- `supabase/migrations/178_duplicate_payment_block.sql`: `private.claim_problems`(096 정의 + 한 조건) — 항목 문제 `duplicate_payment`. 같은 결의서 안 두 장이거나, 같은 회사의 상신·승인·지급 결의서에 같은 결제가 있으면. 작성 중·반려끼리·승인번호 없는 비슷한 건은 경고만(D-079)
- `src/lib/claims/problems.ts`: 표시 이름 "이미 청구한 결제(승인번호·날짜·금액이 같아요) — 이 영수증은 지워 주세요"
- `src/components/employee/item-editor.tsx`: 중복 경고에 "승인번호·날짜·금액이 모두 같고 이미 상신된 결제는 두 번 지급되지 않게 상신할 수 없어요"
- spec: `spec/data/expense-lifecycle.md` §2, `spec/features/receipt-parser.md`
- 테스트: DB `supabase/tests/111_duplicate_payment.sql`(5경우), E2E `.responsive/live/e2e-duplicate-payment.mjs`

## 특이 사항
- 운영 DB 적용(사용자 승인 2026-12-03). 이미 상신된 예전 건은 건드리지 않음. 다른 직원 것이어도 막지만 누구 것인지는 보여 주지 않음.
