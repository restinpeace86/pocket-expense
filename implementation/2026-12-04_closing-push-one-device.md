# 세무 마감 알림 중복 발송 수정 (D-334, todo_improvement 개선사항 1)

- 구현 일시: 2026-12-04
- 구현 대상: 세무 마감일 알림이 같은 사람의 여러 브라우저(삼성 인터넷·크롬)에 중복 발송

## 원인
- 아침 cron(`/api/cron/morning`) → `runClosingReminders`(`lib/push/closing.ts`)가 `closing_admin_targets`(사람당 하루 1행)를 받아 `push_logs` upsert(unique member_id·kind·ref·sent_on, ignoreDuplicates)로 하루 한 번을 잡음 — 여기까지는 사람 단위로 정상.
- 그다음 `pushToMembers`가 그 사람의 **모든 구독**(`push_subscriptions` 브라우저별 + `push_app_tokens`)으로 보냄. 같은 휴대폰의 삼성 인터넷·크롬은 둘 다 안드로이드 웹 구독이라 D-228의 "앱 있으면 안드로이드 웹 생략"에도 안 걸려 둘 다 받음.

## 변경 사항
- `src/lib/push/one-device.ts`(새): `devicesByMember`(사람별 기기 순서: 설치 앱 → 웹 구독, 각각 최근 등록 순), `deliverOnePerMember`(보내질 때까지 차례로, 사람당 최대 1번)
- `src/lib/push/server.ts`: `pushToMembersOnce` — 대표 기기 하나로, 끝난 구독(404·410·FCM gone) 삭제, 보낸 기기 last_sent_at
- `src/lib/push/closing.ts`: `pushToMembers` → `pushToMembersOnce`
- 테스트: `one-device.test.ts`(두 브라우저 → 1번·최근 구독, 다른 사람 각각, gone이면 다음 기기, 모두 실패), `closing.test.ts`(사람마다 1번, 같은 날 재실행 0, 동시 실행 2회 → 사람마다 1번)
- spec `spec/features/web-push.md` 추가

## 특이 사항
- DB 변경 없음(구독 데이터 그대로).
- 월말 마감 알림만 바꿈. 채팅·결재·공지·월간 리포트 등은 지금처럼 모든 기기로.
- PC 브라우저도 알림을 켜 둔 사람은 이제 마감 알림을 대표 기기(설치 앱 또는 가장 최근에 알림을 켠 브라우저) 하나로만 받음.
- 실제 발송 E2E는 하지 않음: 오늘(12/4)이 세무 마감 당일이라 cron을 돌리면 실제 회사 관리자에게 발송됨 — 단위 테스트로 대신하고, 다음 마감 알림(1/1 마감 주간 시작) 때 운영 push_logs로 확인.
