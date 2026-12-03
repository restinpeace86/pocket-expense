# 정산 계좌 바꾸면 관리자 알림 + 예금주 확인 (D-329)

- 구현 일시: 2026-12-03
- 구현 대상: 결정사항 검토 B-2

## 변경 사항
- `src/lib/employee/bank.ts`(새): bankChanged · holderMismatch · maskAccount (+ `bank.test.ts`)
- `src/lib/notify/bank-change.ts`(새): 관리자(본인 제외) 앱 알림 + 채팅 [알림]방 카드, 계좌번호 끝 4자리만
- `src/app/workspace/[id]/employee/profile/actions.ts`: 저장 전 계좌를 읽어, 있던 계좌가 바뀌거나 지워지면 알림(처음 등록은 알리지 않음)
- `src/components/employee/profile-form.tsx`: 예금주 ≠ 내 이름 안내, "계좌를 바꾸면 관리자에게 알림이 가요"
- `src/components/claims/payouts-view.tsx`: 예금주 ≠ 직원 이름 배지
- E2E `.responsive/live/e2e-bank-change.mjs`(11)

## 특이 사항
- DB 변경 없음. 막지 않고 알려만 준다(가족 명의 계좌 등은 회사가 판단).
