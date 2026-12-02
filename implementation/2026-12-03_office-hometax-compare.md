# 세무사무소 홈택스 자료 대조 (D-327)

- 구현 일시: 2026-12-03
- 구현 대상: 세무사무소 세무 자료 화면에서 홈택스 매입 자료(사업용 신용카드·현금영수증·전자세금계산서)로 회사가 넘긴 지출 대조 → 회사에 확인 요청

## 변경 사항
- `src/lib/cards/statement.ts`: `detectColumns(table, keys?, excludes?)` — 머리글 이름 목록을 넘길 수 있게(카드사 기본 규칙은 그대로)
- `src/lib/cards/reconcile.ts`: `reconcile(rows, items, days = 1)` — 날짜 차이 허용 값
- `src/lib/hometax/parse.ts`: `readHometaxCells` — 대조용 전체 표(날짜·숫자 값 그대로)
- `src/lib/hometax/compare.ts`(새): 홈택스 머리글 규칙, 날짜 허용(카드·현금 ±1, 세금계산서 ±7), `compareHometax`, 확인 요청 문장(500자 나눔)
- `src/lib/hometax/server.ts`: `hometaxCells` — RLS로 볼 수 있는 행의 원본만 읽음
- `src/app/tax-office/[companyId]/hometax-actions.ts`: `compareOfficeHometaxAction` — 고객사 확인 → 원본 읽기 → 열 찾기(사무소가 고른 열 검증) → 그 달 승인 지출과 대조. 저장 안 함
- `src/components/tax-office/hometax-compare.tsx`(새): 결과 칩·회사 자료에 없음(골라서 요청)·사비 청구·홈택스에 없음(영수증별 요청)·열 직접 고르기
- `src/components/tax-office/hometax-files.tsx`: 사무소 제목 "홈택스 자료로 대조하기"·[선택]·3단계 안내·기본 종류 사업용 카드, 파일마다 대조
- `src/components/tax-office/tax-office-month-view.tsx`: 칸을 확인 요청 바로 아래로, 확인 요청은 기존 `createTaxRequestAction`
- 테스트: `src/lib/hometax/compare.test.ts`, E2E `.responsive/live/e2e-hometax-compare.mjs`, `e2e-hometax.mjs` 사무소 칸 이름 반영

## 특이 사항
- 실제 홈택스 내려받기 파일 견본이 아직 없어 공개 화면 기준 머리글로 만들었다. 사무소가 열을 직접 고를 수 있다. 12월 중순 실제 파일로 확인(todo 8-12f).
- DB·권한 변경 없음. 회사 화면은 바뀌지 않음.
