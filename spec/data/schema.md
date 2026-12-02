# [Spec] 데이터 스키마 (단일 출처)

> 이 문서가 테이블·컬럼·enum의 유일한 기준이다. 다른 문서와 다르면 이 문서를 따른다. (D-001)
> 모든 테이블은 `id uuid PK default gen_random_uuid()`, `created_at`, `updated_at timestamptz`(updated_at 트리거)를 가진다. 아래 표에서는 생략한다.
> 금액은 모두 원 단위 정수(`integer`)다.
> **격리 구현(T1)**: 회사 데이터 테이블은 모두 `company_id NOT NULL`이고, 회사 데이터끼리의 참조는 `(id, company_id)` 복합 외래키로 묶어 다른 회사 행을 가리킬 수 없다. 실제 정의는 `supabase/migrations/001~005`, 검증은 `supabase/tests/001_tenant_isolation.sql`.
> **경비 구조 (D-034)**: 지출결의서 1건(`expense_claims`, 헤더) 안에 영수증 항목 N건(`expense_items`, 행). 결재·상태·정산완료는 결의서 단위, 카테고리·금액 계산·영수증은 항목 단위다.

## 1. Enum

| 이름 | 값 |
|---|---|
| `member_role` | `super_admin`(최고 관리자, 회사당 1명), `admin`(관리자), `employee`(직원) (D-038) |
| `member_status` | `pending`(승인 대기), `approved`(활성), `inactive`(비활성/퇴사) |
| `claim_status` | `draft`, `submitted`, `approved`, `rejected`, `paid` (결의서 상태) |
| `expense_category` | `meal`(일반 식대), `trip`(출장비), `meeting`(외부 미팅비), `purchase`(회사 물품 구매, D-076) (항목 카테고리. 출장 중 비용은 모두 `trip`, D-035) |
| `purchase_type` | `pantry`(탕비실·간식), `office_supplies`(사무용품·소모품), `small_equipment`(비품 — 오래 쓰는 물건, D-136) — `purchase`일 때만 (D-076) |
| `payment_method` | `corporate_card`(법인카드, 기본값), `personal_card`(개인(사비): 개인카드·현금 등 직원 돈) (D-048) |
| `trip_type` | `meal`(출장 식비), `public_transport`(대중교통), `taxi`(택시), `toll_parking`(통행료·주차), `lodging`(숙박), `own_car`(자차 유류비), `other`(기타) |
| `distance_source` | `api`(카카오 길찾기 산출), `manual`(직접 입력) |
| `approval_step_kind` | `review`(사전 검토, 결재라인), `final`(관리자 최종 승인) (D-039) |
| `meal_limit_mode` | `split`(절사: 초과분 개인 부담), `notify`(알림: 전액 지원 + 한도 초과 배지) (D-041) |
| `evidence_type` | `card_slip`(카드매출전표), `cash_receipt`(현금영수증), `tax_invoice`(세금계산서), `simple_receipt`(간이영수증), `other`(기타·증빙 없음) (D-051) |
| `billing_status` | `free_trial`(한시 무료 제공), `active`(유료 구독 — 결제 연동 후) (D-046) |
| `invitation_status` | `invited`(초대 대기), `accepted`, `canceled` (D-042) |
| `approval_step_status` | `waiting`(앞 단계 대기), `pending`(내 차례), `approved`, `rejected`, `skipped`, `canceled` |
| `parse_status` | `none`, `parsing`, `success`, `failed` |
| `notification_status` | `queued`, `sent`, `failed` |
| `claim_deadline_type` | `none`(사용 안 함), `end_of_month`(결제월 말일까지), `days_after`(결제일로부터 N일), `next_month_day`(결제한 다음 달 N일까지, D-064) |

## 2. 테이블

### 2.1 `companies` — 회사(Workspace)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| name | text | not null | 회사명 |
| business_number | text | not null, 숫자 10자리 | 사업자등록번호 (회사 등록 시 필수, D-056) |
| business_status | text | not null, default 'skipped' | 국세청 조회 판정: skipped / bypass / active / suspended / unverified (D-057) |
| business_verified_at | timestamptz | null | 국세청 확인 시각 |
| invite_code | text | not null, unique | 직원 초대 코드 (재발급 가능) |
| meal_limit_enabled | boolean | not null, default true | false면 식대 한도 없이 전액 지원 (D-068) |
| meal_limit_per_person | integer | not null, default 10000 | 1식 1인당 지원 한도 (일반 식대·출장 식비 공통, D-040) |
| meal_limit_mode | meal_limit_mode | not null, default 'split' | 한도 초과 처리 방식 (D-041) |
| fuel_enabled | boolean | not null, default true | false면 자차 유류비(own_car) 항목을 받지 않음 (D-068) |
| odometer_photo_required | boolean | not null, default false | 자차 유류비에 계기판 사진 2장 필수 (D-070) |
| fuel_rate_per_km | integer | not null, default 200 | 자차 km당 유류비 단가 |
| claim_deadline_type | claim_deadline_type | not null, default 'next_month_day' | 청구 기한 방식 (D-031, D-064) |
| claim_deadline_days | integer | default 5, 1~90 | `days_after`: 결제일로부터 N일(1~90) / `next_month_day`: 다음 달 N일(1~28). 그 외 방식이면 null |
| policy_confirmed_at | timestamptz | null | 관리자가 정산 정책을 처음 저장한 시각. null이면 홈에 정책 확인 안내 (D-068) |
| billing_status | billing_status | not null, default 'free_trial' | 과금 상태 (D-046) |
| receipt_credits_granted | integer | not null, default 100 | 지급된 무료 크레딧(회사 생성 시 100) |
| receipt_credits_used | integer | not null, default 0 | 사용한 크레딧. `used ≤ granted` 체크 제약 |
| first_purchase_at | timestamptz | null | 첫 유료 결제 시각(D-134). null이면 첫 결제 50% 할인 대상. 사용자 수정 불가, 결제 승인 서버 처리만 채움 |
| last_event_bonus_at | timestamptz | null | 마지막 이벤트 추가 지급 시각 (D-054) |
| event_bonus_acknowledged_at | timestamptz | null | 관리자가 이벤트 지급 배너를 확인한 시각 |

### 2.1a `billing_plans` — 요금제 (D-046, 표시용)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| code | text | not null, unique | `starter` / `standard` / `pro` (D-081) |
| name | text | not null | 스타터 / 프로 / 비즈니스 (D-198, 코드 starter / standard / pro) |
| max_members | int | null = 제한 없음 | 직원 수(D-198, migration 103) — 10 / 20 / null. 막는 것은 결제 연동 때 |
| monthly_price | integer | not null | 29000 / 49000 / 89000 (공급가액, 부가세 별도, D-133) |
| annual_price | integer | null | 연간 선결제 총액. **지금은 비움**(월간 결제로 먼저 — D-133). 다시 도입하면 채움 |
| monthly_receipts | integer | not null | 150 / 400 / 800 |
| recommended_size | text | null | 5인 미만 / 5~15인 / 영업·현장직이 많은 팀 |
| sort_order | integer | default 0 | |
| is_purchasable | boolean | not null, default false | 결제 가능 여부. 결제 연동 전까지 false (D-046) |
| is_unlimited | boolean | not null, default false | 무제한 요금제(장수는 공정 사용 기준) (D-077) |
| is_featured | boolean | not null, default false | 화면에 "추천" 표시 (D-077) |
| chat_storage_mb | integer | null | 회사별 채팅 첨부 저장 한도(D-204, migration 108) — 1024 / 3072 / 10240 |
- `id`·`created_at` 외 회사와 무관한 공용 데이터. 시드 마이그레이션으로 넣는다.

### 2.1a2 `billing_addons` — 추가 크레딧 상품 (D-133, 공용 데이터)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| code | text | unique | `receipts_50` |
| name | text | not null | 추가 크레딧 50장 |
| receipts | integer | > 0 | 50 |
| price | integer | > 0 | 8000 (공급가액, 부가세 별도) |
| sort_order | integer | default 0 | |
| is_purchasable | boolean | default false | 결제 연동 전까지 false |
- 로그인 사용자 읽기만(anon 불가), 쓰기는 마이그레이션으로만.

### 2.1a5 세무사무소 (D-149, migration 076 — D-148의 `tax_agent_links`는 걷어냄)
`tax_offices` — 세무사무소
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | uuid | PK | |
| name | text | 1~100자 | 사무소명 |
| business_number | text | 숫자 10자리, unique | 사업자등록번호(회사 등록과 같은 국세청 확인) |
| business_status | text | skipped/bypass/active/suspended/unverified | 확인 결과 |
| contact_email | text | 소문자, unique | 사무소 이메일 = 등록한 계정의 확인된 이메일. 회사가 이 이메일로 사무소를 지정 |
| invite_code | text | 8자, unique | 소속 세무사 초대 코드(`/tax-join/{코드}`) |

`tax_office_members` — 사무소 구성원(회사 `members`와 별개)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | uuid | PK, unique (id, office_id) | |
| office_id | uuid | FK tax_offices (cascade) | |
| auth_user_id | uuid | FK auth.users, **unique** | 계정당 사무소 1개 |
| name / phone / email | text | 이름 1~50자, 휴대폰(선택), 이메일 소문자 | |
| role | text | admin / staff | 사무소 관리자 / 소속 세무사 |
| status | text | active / inactive | 이용 중지면 아무것도 못 봄 |
| terms_agreed_at·privacy_agreed_at·terms_version·privacy_version | | | 약관·개인정보 동의 |

`company_tax_offices` — 회사 → 사무소 연결·배정(회사당 1행)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | PK, FK companies (cascade) | |
| office_name | text | 1~100자 | 회사가 적은 사무소명 |
| office_email | text | 소문자·이메일 형식 | 회사가 적은 사무소 이메일(연결 기준) |
| agent_name / agent_email / agent_phone | text | 선택 | 회사가 아는 담당 세무사(참고, 이메일이 구성원과 같으면 자동 배정) |
| office_id | uuid | FK tax_offices (set null), null | 사무소가 등록되면 채움(그 전엔 가입 대기) |
| assigned_member_id | uuid | (assigned_member_id, office_id) FK tax_office_members (set null) | 사무소가 배정한 담당 세무사 |
| updated_by_member_id | uuid | (member_id, company_id) FK, null | 마지막으로 저장한 회사 관리자 |
- 세 테이블 모두 RLS 강제. 고객 읽기는 `company_tax_offices`만, 자기 회사 관리자만. 나머지는 모두 함수로(`spec/screens/tax-office.md` §4). 계정과목·분류 연결에는 사무소 정책(열람 가능한 회사만 조회·추가·수정).
- D-189(migration 099): `company_tax_offices.card_via_hometax` boolean 기본 true(고객사 법인카드 내역을 홈택스로 받아 위하고에 넣는지 — 끄면 위하고 일반전표에 법인카드도), `tax_offices.main_template_id` → tax_office_templates(set null, null = 더존 위하고 일반전표). 바꾸기: `set_company_card_via_hometax`(그 고객사를 볼 수 있는 사무소 구성원), `set_tax_office_main_template`(사무소 관리자). 읽기: `tax_export_options(company)`(회사 관리자·볼 수 있는 사무소 구성원, 연결 없으면 기본값).

### 2.1a6 `tax_office_templates` — 세무사무소 월말 결산 양식 (D-150, migration 077)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | uuid | PK | |
| office_id | uuid | FK tax_offices (cascade) | 사무소당 10개까지 |
| name | text | 1~50자 | 양식 이름 |
| target | text | all / corporate_card / personal | 넣을 지출 |
| file_path | text | null 또는 `{office_id}/{uuid}.xlsx` | 올린 양식 파일(null = 초안, 칸 구성만) |
| file_name / sheet_name | text | | 원래 파일명 / 채울 시트 |
| header_row | integer | 1~50 | 머리글 줄(그 아래부터 채움) |
| columns | jsonb | 1~80칸 `[{index, header, field, fixed?}]`, `private.valid_template_columns` | 칸 → 항목 연결 |
| created_by | uuid | FK tax_office_members (set null) | |
- RLS 강제, 사용자 직접 접근 없음(함수로만). 파일 보관함 `tax-office-templates`는 비공개·사용자 정책 없음(서버 운영 키만).

### 2.1a7 `account_title_changes` — 세무사무소 계정과목 변경 이력 (D-152, migration 079)
| 컬럼 | 타입 | 설명 |
|---|---|---|
| company_id | uuid FK companies (cascade) | |
| entity / action | text | title·mapping / insert·update·delete |
| detail | jsonb | 계정과목: old/new name·code, 연결: category·trip_type·purchase_type·condolence_target·old/new title |
| actor_name / office_name | text | 바꾼 사무소 구성원·사무소명(사무소가 지워져도 남음) |
| created_at | timestamptz | |
- 트리거(`account_titles`·`account_title_mappings`)가 그 회사를 볼 수 있는 사무소 구성원의 변경만 기록. 읽기: 회사 관리자·그 회사를 보는 사무소 구성원. `company_tax_offices`에 `released_at`·`released_office_name`(사무소가 해제) 추가.

### 2.1a8 `tax_export_downloads` — 세무 자료 내려받기 기록 (D-153, migration 081)
| 컬럼 | 타입 | 설명 |
|---|---|---|
| company_id | uuid FK companies (cascade) | |
| actor_kind | text | company / tax_office |
| actor_name / office_name | text | 받은 사람 / 세무사무소명 |
| month | text | YYYY-MM |
| kind | text | preview / package / office_xlsx / office_zip / template |
| template_name | text | 결산 양식 이름 |
| row_count | integer | 그 달 승인 지출 건수 |
| closed | boolean | 받을 때 회사 마감 여부 |
- 쓰기는 `log_tax_export`(그 회사 관리자 또는 그 회사를 볼 수 있는 사무소 구성원만), 읽기는 회사 관리자만.

### 2.1a9 `card_reconciliations`·`card_reconcile_issues` — 법인카드 대조 결과 (D-154, migration 082)
- `card_reconciliations`: 회사·달(YYYY-MM) unique, 파일명·기간·짝 맞음/사비로 올림/결의서 없음/내역에 없음/취소 건수, 저장한 사람·시각. 카드 내역 원본은 저장하지 않음.
- `card_reconcile_issues`: 맞지 않는 건 — kind(missing·personal·extra), fingerprint(다시 대조해도 같은 건을 찾는 지문, 대조 안 unique), 사용일·가맹점·금액·카드 끝 4자리·연결 영수증(같은 회사만)·결의서 제목·직원 이름, status(open·claim_requested·personal_use·fixed·refunded·tax_review — 구분별 허용 값 제약), memo(세무사 확인 필요는 필수), 처리한 사람·시각.
- RLS 강제. 읽기: 회사 관리자·그 회사를 보는 세무사무소 구성원. 쓰기: `save_card_reconciliation`(관리자, 같은 달 덮어쓰기 + 처리 유지)·`set_card_issue_status`(관리자).

### 2.1a4 `company_referrals` — 추천 회사·추천인 (D-147, migration 074, 회사당 1건)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | PK, FK companies (cascade) | 추천을 적은(가입한) 회사 |
| member_id | uuid | (member_id, company_id) FK, null | 적은 최고 관리자 |
| kind | text | company / person | 추천 유형 |
| referrer_company_id | uuid | FK companies (set null), 자기 회사 불가 | 추천 회사 |
| referrer_company_name | text | 1~100자 | 적을 때의 추천 회사 이름(회사가 지워져도 남음) |
| referrer_name | text | 1~50자 | 추천인 이름 |
| referrer_phone | text | 010 형식 숫자 | 추천인 휴대폰 |
| created_at | timestamptz | | 적은 시각 |
- RLS 강제. 고객은 자기 회사 최고 관리자만 읽기(적었는지 확인), 쓰기는 `save_company_referral`(최고 관리자, 회사당 1회, 고치기·지우기 없음)로만. 회사 검색은 `search_referral_companies`(최고 관리자, 2자 이상, 8곳, 이름만, 자기 회사 제외). 운영자는 service role로 읽는다.

### 2.1a3 `feedback_surveys` — 후기·설문 (D-130, 회사당 1건)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null, **unique** | 회사당 1회 |
| member_id | uuid | (member_id, company_id) FK, null | 제출한 관리자 |
| rating | smallint | 1~5 | 만족도 |
| useful_feature | text | receipt_ai / kakao_approval / tax_export / form_template / meal_split / trip / payouts / other | |
| industry | text | construction / interior / it / manufacturing / distribution / service / nonprofit / other | |
| company_size | text | 1-4 / 5-10 / 11-30 / 31+ | |
| job_role | text | ceo / site_manager / finance / office_admin / team_lead / other | |
| review | text | null, 1~100자 | 한 줄 후기(선택) |
| display_consent | boolean | default false | 홈페이지 소개 동의 |
| is_displayed | boolean | default true | 운영자가 끄면 랜딩에서 숨김 |
| is_featured | boolean | default false | 운영자가 고른 대표 후기 — 랜딩에 먼저(D-135, migration 069) |
| credits_granted | integer | default 100 | 지급한 장수 |
- RLS: 자기 회사 관리자만 읽기. 쓰기는 `submit_feedback_survey`(관리자, 1회, +100)로만, 숨김은 운영자(service role). anon 권한 없음.

### 2.1b `credit_ledger` — 크레딧 이력 (D-046)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| delta | integer | not null | +100(무료 지급·이벤트 추가 지급) / -1(영수증 업로드) |
| reason | text | not null | `free_trial_grant` / `receipt_upload` / `event_bonus` (D-054) / `survey_bonus` (D-130) |
| item_id | uuid | FK expense_items, null | 차감 대상 항목 |
| member_id | uuid | FK members, null | 업로드한 사람 |

### 2.1c `business_verifications` — 사업자번호 조회 기록 (D-057, 서버 service role 전용)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| b_no | text | not null, 숫자 10자리 | |
| auth_user_id | uuid | FK auth.users | 조회한 사용자 (본인 조회 결과만 인정) |
| status | text | active / suspended / closed / not_registered / unverified | |
| status_label | text | null | 국세청 상태 문구 |
| raw | jsonb | null | 원본 응답 |
| checked_at | timestamptz | not null | |
- 앱 사용자(anon·authenticated) 권한 없음. 설정은 `private.app_settings`(`business_verify_mode`, `business_verify_bypass_numbers`).

### 2.2 `departments` — 부서
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| name | text | not null, unique(company_id, name) | 부서명 |
| sort_order | integer | default 0 | |

### 2.3 `members` — 직원/관리자 (D-005)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| auth_user_id | uuid | FK auth.users, not null, **unique** | 1계정 1회사 (D-004) |
| company_id | uuid | FK companies, not null | |
| name | text | not null | 실명 |
| phone | text | not null | 휴대폰 번호(숫자만 저장). 알림톡 수신 번호. 인증 수단 아님 (D-002) |
| email | text | null | OAuth 계정 이메일 |
| department_id | uuid | FK departments, null | 직원 가입 시 필수. 회사 등록자는 null(부서 없음) 가능, 부서 삭제 시 null. **null은 모든 기능에서 정상 상태**(결재라인=회사 기본, 표시="부서 없음") (D-058) |
| position | text | null | 직급/직책 (선택) |
| employee_number | text | null | 사번 (선택) |
| vehicle_number | text | null | 차량번호 (선택, 자차 출장비용) |
| meal_limit_override | integer | null | 개인별 예외 1식 한도. null이면 회사 공통 (D-044) |
| joined_via | text | not null, default 'shared_link' | `shared_link`(공용 링크/QR → 승인 대기) / `invitation`(개별 초대 → 즉시 활성) / `company_creation` |
| last_reminded_at | timestamptz | null | 마지막 독촉 알림 발송 시각 (하루 1회 제한, D-043) |
| role | member_role | not null, default 'employee' | `super_admin`은 회사당 정확히 1명 (partial unique: company_id where role='super_admin') |
| status | member_status | not null, default 'pending' | |
| privacy_agreed_at | timestamptz | not null | 개인정보 수집·이용 동의 시각 |
| terms_agreed_at | timestamptz | null | 서비스 이용약관 동의 시각 (D-059) |
| terms_version / privacy_version | text | null | 동의한 문서 버전 (`private.app_settings`) |
| optional_consent_at | timestamptz | null | 선택 항목(정산 계좌·차량번호) 동의 시각. 없으면 선택 항목 저장 불가 |
| approved_at | timestamptz | null | 관리자 가입 승인 시각 |
| receives_car_allowance | boolean | not null, default false | 자가운전보조금 수령 직원. true면 자차 유류비 청구 불가 (D-070) |
| ui_theme | text | null, 영문 소문자 2~20자 | 화면 색상(팔레트 이름, D-067). 본인만 수정. 모르는 값·null이면 기본(A) |

### 2.3a `member_invitations` — 개별 초대 (D-042)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| name | text | not null | 초대 대상 이름 |
| phone | text | null | 휴대폰(알림톡 초대 시 필수) |
| department_id | uuid | FK departments, null | |
| position | text | null | 직급 |
| token | text | not null, unique | 개인 초대 링크 토큰(추측 불가 난수) |
| status | invitation_status | not null, default 'invited' | |
| invited_by_member_id | uuid | FK members, not null | |
| accepted_member_id | uuid | FK members, null | 가입 완료 시 연결 |
| last_sent_at | timestamptz | null | 마지막 알림톡 발송 시각 |

### 2.4 `member_bank_accounts` — 정산 계좌 (선택, 민감정보 분리)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| member_id | uuid | FK members, unique | |
| company_id | uuid | FK companies | RLS용 |
| bank_name | text | not null | |
| account_number | text | not null | |
| account_holder | text | not null | 예금주 |

### 2.5 `form_templates` — 사내 지출결의서 양식 (D-019)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies | |
| version | integer | not null, unique(company_id, version) | 1부터 증가 |
| schema | jsonb | not null | 양식 정의 객체 — 헤더 필드 + 항목(표) 필드 (`spec/features/form-template.md` §3) |
| source_file_path | text | null | 업로드한 원본 양식 파일 (Storage `form-templates`) |
| ai_extracted_schema | jsonb | null | LLM 1차 추출 원본 (보정 전) |
| is_active | boolean | not null, default false | 회사당 활성 양식 최대 1개 (partial unique) |

### 2.6 `approval_lines` / `approval_line_steps` — 결재라인 설정 (D-011)
`approval_lines`
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies | |
| name | text | not null | 예: "기본 결재라인", "영업팀 결재라인" |
| department_id | uuid | FK departments, null | null = 회사 기본 결재라인 |
| | | unique(company_id, department_id) — null 포함 회사당 기본 1개 | |

`approval_line_steps`
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| approval_line_id | uuid | FK approval_lines, cascade | |
| company_id | uuid | FK companies, not null | 격리·RLS용 (복합 FK) |
| step_order | integer | not null, unique(approval_line_id, step_order) | 1부터 |
| approver_member_id | uuid | FK members, not null | 사전 검토자. `approved` 상태 멤버(역할 무관) (D-039) |

### 2.5a `corporate_cards` — 법인카드 (선택 기능, D-055, `spec/features/corporate-cards.md`)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| nickname | text | not null | 별칭 (예: 대표 법인카드) |
| bin6 | text | null, 숫자 6자리 | 카드번호 앞 6자리(BIN, D-083). 예전 카드는 null |
| last4 | text | not null, 숫자 4자리, unique(company_id, bin6, last4) nulls not distinct where is_active | 카드 끝 4자리. **카드번호 전체(가운데 6자리)·유효기간·CVC는 저장하지 않는다** |
| holder_member_id | uuid | FK members, null | 담당자(표시용) |
| issuer | text | null, check(shinhan·kb·samsung·hyundai·hana·woori·lotte·bc·nh·other) | 카드사(D-323). 예전 카드는 null |
| card_kind | text | null, check(corporate·business) | 법인 명의 / 대표자 명의 사업용 카드(D-323) |
| is_active | boolean | not null, default true | 해지 시 false (삭제 대신) |

### 2.5b `card_reconcile_skips` — 카드 대조 안내 미루기 (D-324)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, PK | |
| month | text | PK, YYYY-MM | 마감할 달 |
| until | date | null | null = 그 달 안 봄, 날짜 = 그날 전까지 미룸 |
| created_by_name | text | null | 누른 관리자 |
- 쓰기는 `skip_card_reconcile(p_month, p_days)`·`unskip_card_reconcile(p_month)`(관리자), 읽기는 그 회사 관리자.

### 2.6a `account_titles` / `account_title_mappings` — 계정과목 (D-036, `spec/features/account-titles.md`)
`account_titles`
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| name | text | not null, unique(company_id, name) | 계정과목명 (예: 여비교통비) |
| code | text | null | 세무사무소 회계 프로그램 계정코드 |
| sort_order | integer | default 0 | |

`account_title_mappings`
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| category | expense_category | not null | 내부 분류: 카테고리 |
| trip_type | trip_type | null | 내부 분류: 출장 세부 유형 (`trip`일 때만, 그 외 null) |
| purchase_type | purchase_type | null | 내부 분류: 물품 구매 세부 유형 (`purchase`일 때만, 그 외 null, D-076) |
| account_title_id | uuid | FK account_titles, not null | |
| | | unique(company_id, category, trip_type) — null 포함 | |

### 2.7 `expense_claims` — 지출결의서 (헤더, 결재 단위) (D-034)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| member_id | uuid | FK members, not null | 청구자 |
| form_template_id | uuid | FK form_templates, null | 작성 당시 활성 양식 |
| title | text | not null | 결의서 제목. 예: "10/15 부산 출장" (자동 제안, 수정 가능) |
| description | text | null | 지출 사유(공통 사유) |
| exception_memo | text | null, 500자 이하 | 예외 소명 사유(주말·심야 등 예외 건 해명, 선택, D-084) |
| trip_transport | trip_transport enum(own_car, public_transport) | null | 출장 이동 수단 (D-085) |
| is_business_trip | boolean | not null, default false | 출장 결의서 여부 (D-035) |
| trip_destination | text | null | 출장지. `is_business_trip`이면 상신 시 필수 |
| trip_start_date / trip_end_date | date | null | 출장 기간. `is_business_trip`이면 상신 시 필수 |
| trip_purpose | text | null | 출장 목적. `is_business_trip`이면 상신 시 필수 |
| status | claim_status | not null, default 'draft' | |
| header_custom_payload | jsonb | not null, default '{}' | 양식 헤더 고유 항목 값 `{ field_key: value }` |
| item_count | integer | not null, default 0 | 항목 수 (서버가 항목 변경 시 갱신) |
| total_amount | integer | not null, default 0 | 항목 `amount` 합계 (서버 갱신) |
| total_company_supported | integer | not null, default 0 | 항목 회사지원금 합계 (서버 갱신) |
| total_personal_burden | integer | not null, default 0 | 항목 개인부담금 합계 (서버 갱신) |
| self_approved | boolean | not null, default false | 본인 최종 결재로 결재 생략 승인 여부 (D-026) |
| settlement_required | boolean | null | 승인 시 결정: 지급·납부할 금액이 있으면 true(정산 대기), 없으면 false(바로 `paid`) (D-047) |
| current_round | integer | not null, default 0 | 결재 회차 (상신마다 +1) |
| rejection_reason | text | null | 최근 반려 사유 |
| submitted_at / approved_at / rejected_at / paid_at | timestamptz | null | 상태 전이 시각 |
| paid_by_member_id | uuid | FK members, null | 정산완료 처리자 |

### 2.8 `expense_items` — 영수증 항목 (행) (D-034)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| claim_id | uuid | FK expense_claims, cascade, not null | 소속 결의서 |
| company_id | uuid | FK companies, not null | RLS용 |
| sort_order | integer | not null, default 0 | 결의서 안 표시 순서 |
| category | expense_category | null (상신 시 필수) | |
| payment_method | payment_method | not null, default 'corporate_card' | (D-010, D-048) |
| expense_date | date | null (상신 시 필수) | 결제/사용 일자. 출력 기준월 (D-016) |
| merchant_name | text | null | 가맹점명 (자차는 null 허용) |
| merchant_business_number | text | null | 가맹점 사업자등록번호(숫자 10자리 저장, 표시 `000-00-00000`). AI 추출 후 직원 확인 (D-050) |
| evidence_type | evidence_type | null (상신 시 필수) | 증빙구분. AI 추정 후 직원 확인 (D-051) |
| card_last4 | text | null | 영수증 카드 끝 4자리(전부 보일 때) 또는 맞은 등록 카드의 끝 4자리 (D-083). 영수증 카드번호(가린 모양)는 `ai_parsed_payload.card_number_masked` |
| corporate_card_id | uuid | FK corporate_cards, null | 사용한 법인카드. 등록 카드가 있고 결제수단이 법인카드면 상신 시 필수 |
| credit_charged | boolean | not null, default false | 이 항목 영수증 업로드로 크레딧을 차감했는지(교체 시 추가 차감 방지) |
| amount | integer | null (상신 시 필수) | 총 결제금액 |
| supply_amount | integer | null | 공급가액 (D-017) |
| vat_amount | integer | null | 부가세 (D-017) |
| headcount | integer | null, ≥1 | 인원수. 일반 식대·출장 식비 필수(기본 1), `meeting` 선택 (D-009, D-040) |
| applied_meal_limit_per_person | integer | null | 계산 시점 1인 한도 스냅샷(개인 예외 한도 반영) (D-018, D-044) |
| applied_meal_limit_mode | meal_limit_mode | null | 계산 시점 한도 처리 방식 스냅샷 (D-041) |
| company_supported_amount | integer | null | 회사 지원금 |
| personal_burden_amount | integer | not null, default 0 | 개인 부담금 |
| purpose | text | null | 항목 적요. `meeting` 필수 |
| attendees | text | null | 참석자 (`meeting`) |
| client_name | text | null | 거래처/상대 회사명 (`meeting`) |
| receipt_path | text | null | Storage `receipts` 경로. `own_car` 외 상신 시 필수 |
| parse_status | parse_status | not null, default 'none' | |
| ai_parsed_payload | jsonb | null | LLM 파싱 원본 결과 |
| paid_time | time | null | 결제 시각 — AI 참고 정보, 서버 함수로만 (D-079) |
| approval_number | text | null, `^[0-9A-Za-z]{4,20}$` | 승인번호 — 중복 영수증 확인용, 서버 함수로만 (D-079) |
| merchant_address | text | null, 200자 | 가맹점 주소 — 보여 주기만, 서버 함수로만 (D-079) |
| line_items | jsonb | not null, default `[]`, 최대 50줄 | 품목별 내역 `[{name, quantity, unit_price, amount}]` — 보여 주기만, 서버 함수로만 (D-079) |
| trip_type | trip_type | null | `trip` 필수 |
| purchase_type | purchase_type | null | `purchase` 필수 (D-076) |
| trip_start_date | date | null | 숙박 체크인일 (`lodging`) |
| trip_end_date | date | null | 숙박 체크아웃일 (`lodging`) |
| start_location | text | null | 출발지 주소 (`own_car`) |
| start_lat / start_lng | numeric | null | 출발지 좌표 |
| end_location | text | null | 도착지 주소 (`own_car`) |
| end_lat / end_lng | numeric | null | 도착지 좌표 |
| is_round_trip | boolean | null | 왕복 여부. true면 distance_km = 편도 × 2 (D-069, 기본 왕복) |
| distance_km | numeric(8,1) | null | 주행거리 |
| distance_source | distance_source | null | |
| route_one_way_km | numeric(8,1) | null, 0~5000 | 길찾기(api) 또는 직접 입력(manual) 편도 거리. distance_km = 편도 × (왕복이면 2) (D-085) |
| route_card_path | text | null, `{company_id}/route-cards/%` | 상신 때 서버가 만든 경로 요약 증빙 이미지 경로(직원 쓰기 불가, D-088) |
| odometer_start_path | text | null, `{company_id}/%` | 자차 출발 계기판 사진 경로(D-144). 직원은 `attach_odometer_photo`/`detach_odometer_photo`로만 |
| odometer_end_path | text | null, `{company_id}/%` | 자차 도착 계기판 사진 경로(D-144) |
| route_evidence | jsonb | null | 디지털 증빙 근거: 출발·도착 주소, 길찾기 제공자·편도 m·소요 초·계산 시각(또는 직접 입력 시각) (D-085) |
| applied_fuel_rate_per_km | integer | null | 계산 시점 단가 스냅샷 (D-018) |
| item_custom_payload | jsonb | not null, default '{}' | 양식 항목(표) 고유 필드 값 `{ field_key: value }` |
| account_title_id | uuid | FK account_titles, null | 상신 시 매핑으로 결정 (D-036) |
| account_title_name / account_title_code | text | null | 상신 시점 계정과목명·코드 스냅샷 |
| account_title_overridden | boolean | not null, default false | 관리자가 개별 조정했는지 |
| closed_month | text | null | 세무 마감에 포함된 마감월 `YYYY-MM` (D-045) |

- 결의서 1건의 항목은 1~30건이다.

### 2.9 `claim_approvals` — 결의서별 결재 진행 (스냅샷, D-012)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| claim_id | uuid | FK expense_claims, cascade | |
| company_id | uuid | FK companies | RLS용 |
| round | integer | not null | 결재 회차 |
| step_order | integer | not null, unique(claim_id, round, step_order) | |
| step_kind | approval_step_kind | not null | `review` / `final` (D-039) |
| approver_member_id | uuid | FK members, null | review: 지정 검토자 / final: null(청구자 제외 관리자 이상 누구나) |
| acted_by_member_id | uuid | FK members, null | 실제 처리자 |
| status | approval_step_status | not null | |
| comment | text | null | 반려 사유(반려 시 필수) / 승인 코멘트 |
| flagged_item_ids | uuid[] | not null, default '{}' | 반려 시 결재자가 지목한 문제 항목(선택) |
| acted_at | timestamptz | null | |

### 2.9a `monthly_closings` — 세무 마감 (D-045)
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies, not null | |
| year_month | text | not null, unique(company_id, year_month) | `YYYY-MM` |
| status | text | not null | `closed` (해제 시 행 삭제 대신 `reopened`) |
| closed_at / closed_by_member_id | timestamptz / uuid | | 마감 처리 시각·처리자 |
| reopened_at / reopened_by_member_id / reopen_reason | | null | 마감 해제(최고 관리자) |

### 2.10 `notification_logs` — 알림톡 발송 이력
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| company_id | uuid | FK companies | |
| claim_id | uuid | FK expense_claims, null | |
| recipient_member_id | uuid | FK members, null | 초대(`INVITE`)는 비회원이라 null |
| invitation_id | uuid | FK member_invitations, null | `INVITE` 발송 대상 |
| recipient_phone | text | not null | 발송 시점 번호 |
| template_code | text | not null | `spec/features/kakao-alimtalk.md` §3 |
| payload | jsonb | not null | 템플릿 변수 |
| status | notification_status | not null | |
| provider | text | not null | 발송 드라이버명 (`log` 포함) |
| provider_message_id | text | null | |
| error_message | text | null | |
| sent_at | timestamptz | null | |

### 2.11 사내 메신저·기능 스위치 (D-203, migration 106·107)
- `company_features(company_id, feature messenger|attendance|calendar, enabled)` — 회사별 기능 스위치. 줄이 없으면 메신저만 켜짐(D-206), 나머지 꺼짐. 쓰기는 service role만.
- (D-211·D-212, migration 113) `members.chat_theme`(basic|line|cool, 본인만 쓰기) · `company_chat_settings(company_id pk, attachment_days 30|60|90, updated_by)` — RLS 강제·직접 권한 없음, 쓰기는 `chat_set_attachment_days`(관리자)만.
- (D-210, migration 112) `expense_claims.calendar_event_id` — (calendar_event_id, company_id) → calendar_events, 일정 지우면 null. 쓰기는 `calendar_create_claim`만.
- (D-207, migration 110) `meeting_rooms(company_id, name, sort_order)` — 함수만. `calendar_events.room_id`(복합 FK, 시간 일정만) + exclusion `(room_id =, tstzrange &&)`로 같은 방 겹침 금지.
- (D-206, migration 109) `calendar_events`·`calendar_attendees`·`calendar_view_prefs` — company_id 복합 FK, 표 권한 없음(함수만). `chat_rooms.kind 'notice'` + `notice_member_id`, `chat_messages.kind 'notice'` + `link`. pg_cron 작업 `calendar-meeting-reminders`(10분마다). 자세한 규칙: `spec/features/calendar.md`.
- `chat_rooms`(direct|group|claim, direct_key·claim_id 회사 안 유일) / `chat_members`(last_read_at·joined_at·left_at) / `chat_messages`(text|image|file|system, attachment_*, deleted_at, pushed_at) — 모두 company_id 복합 FK. 쓰기는 definer 함수만, 읽기는 참여자 + 스위치. 자세한 규칙: `spec/features/messenger.md`.
- Storage `chat-files/{company_id}/{room_id}/{message_id}.{ext}` (비공개, 20MB) — 그 방 참여자만.
- (D-204, migration 108) `chat_messages.attachment_thumb_path`·`attachment_thumb_size`(사진 미리보기 `{message_id}_t.webp`), `attachment_purged_at`(90일 지나 파일 지움). 회사 저장 한도 = `billing_plans.chat_storage_mb`(지금은 스타터), 보관 일수 = `private.app_settings.chat_attachment_days`(90).

## 3. RLS 정책 (전 테이블 RLS enable + 아래 정책 필수)
공통 헬퍼: `current_member()` = `auth.uid()`와 `members.auth_user_id`가 일치하고 `status='approved'`인 멤버. `is_admin()` = current_member의 role이 `super_admin` 또는 `admin`. **아래 표의 "admin"은 `is_admin()`(관리자 이상)을 뜻한다.**

| 테이블 | 조회 | 생성/수정/삭제 |
|---|---|---|
| companies | 자기 회사 | admin만 수정. 생성은 회사 생성 서버 액션(서버 전용) |
| departments | 자기 회사 | admin |
| members | 자기 회사 멤버 (pending 본인은 자기 행만) | 본인: 자기 프로필(role·status 제외) / admin: 직원의 status·부서 / role 변경·관리자 비활성화·최고 관리자 넘기기는 `super_admin`만, 서버 액션으로 (`roles-and-permissions.md` §3) |
| member_bank_accounts | 본인, 자기 회사 admin | 본인 |
| form_templates | 자기 회사 | admin |
| approval_lines, approval_line_steps | 자기 회사 | admin |
| account_titles, account_title_mappings | 자기 회사 admin | admin |
| billing_plans | 로그인 사용자 전체 | 서버 전용(시드) |
| corporate_cards | 자기 회사 멤버(별칭·앞 6자리·끝 4자리·담당자만) | admin |
| credit_ledger | 자기 회사 admin | 서버 액션(업로드 차감, 회사 생성 지급)으로만 |
| member_invitations | 자기 회사 admin | admin. 토큰으로 가입하는 경로는 서버 액션 |
| monthly_closings | 자기 회사 admin | 서버 액션(다운로드 시 마감, 해제는 `super_admin`) |
| expense_claims | 본인 결의서 / 해당 결의서의 사전 검토자(claim_approvals에 지정된 멤버) / 자기 회사 admin | 본인: `draft`·`rejected` 상태에서만 수정, `draft`만 삭제. 상태·합계 컬럼은 서버 액션(RPC)으로만 |
| expense_items | 소속 결의서 열람 가능자 (계정과목 컬럼은 admin 화면에서만 표시) | 본인: 소속 결의서가 `draft`·`rejected`일 때만 추가·수정·삭제. 계정과목 컬럼은 서버 액션(상신 스냅샷, admin 개별 조정)으로만 |
| claim_approvals | 해당 결의서 열람 가능자 | 서버 액션(RPC)으로만 |
| notification_logs | 자기 회사 admin | 서버 전용 |

- 승인 대기(`pending`)·비활성(`inactive`) 멤버는 자기 member 행 외 회사 데이터에 접근할 수 없다.
- service role 키는 서버 코드(알림톡 발송, 회사 생성, export)에서만 사용한다.

### 운영자 전용 (D-080) — 고객 역할 접근 불가(권한·정책 없음), 서버가 service role로만 읽는다
- `app_admins` — 운영자 계정: `auth_user_id`(PK, auth.users), `note`, `created_at`. SQL로만 등록.
- `receipt_usage_records` — 크레딧을 쓴 영수증 기록(항목당 1행, 항목을 지워도 남음): `company_id`, `item_id`(unique, FK 없음), `claim_id`, `member_id`·`member_name`, `ledger_id`, `credited_at`, `receipt_path`·`thumb_path`, `parse_status`·`parsed_at`·`ai_parsed_payload`, `claim_title`·`claim_status`, `item_deleted_at`·`item_snapshot`(지울 때의 항목 행), `archived_receipt_path`·`archived_thumb_path`, `photo_purge_after`(삭제 후 3개월)·`photo_purged_at`. 트리거: 크레딧 차감 시 생성, AI 인식 시 갱신, 항목·결의서 삭제 시 스냅샷.

## 4. Storage
| 버킷 | 공개 | 경로 규칙 | 접근 |
|---|---|---|---|
| `receipts` | 비공개 | `{company_id}/{member_id}/{claim_id}/{item_id}.{ext}` + 썸네일 `{item_id}_thumb.webp` (D-073) | 소속 결의서 열람 가능자. signed URL(유효 10분, 화면당 한 번에 묶어 발급)로만 표시 |
| `form-templates` | 비공개 | `{company_id}/{uuid}.{ext}` | 자기 회사 admin |

- 허용 형식: 영수증 jpg/png/webp/pdf, 양식 jpg/png/pdf. 최대 10MB.
- 영수증 보관본은 긴 변 2000px JPEG, 썸네일은 320px WebP로 업로드 전에 브라우저에서 만든다(`spec/common/performance.md` §1).
- (D-214, migration 114) `push_subscriptions.vibrate boolean default true` — 기기별 소리·진동. 본인 구독의 이 칸만 update 가능(RLS).
- (D-216, migration 115) 함수 `calendar_my_trip_events()`·`claim_link_calendar_event(claim, event|null)` — 결의서 쓰기에서 출장·외근 일정 불러오기(`expense_claims.calendar_event_id` 연결은 함수로만).
- (D-217, migration 116·117) `calendar_events.agenda`(2,000자), `calendar_event_files(company_id, event_id, uploaded_by_member_id, path, name, size, mime)` — 복합 FK로 일정·멤버, 일정 삭제 시 연쇄, 표 권한 없음(함수만). 비공개 버킷 `meeting-files/{company}/{event}/…`(올리기 = 일정 만든 사람, 보기 = 같은 회사의 등록된 자료 또는 올린 본인, 지우기 = 올린 본인). `private.chat_storage_used`에 회의 자료 크기 합산.
- (D-218, migration 118) `calendar_event_files.purged_at` — 보관 기간이 지나 파일만 지움. `meeting_files_due`·`meeting_files_mark_purged`(서버 전용), `chat_storage_used`는 지운 자료 제외.

## push_app_tokens (D-228, migration 123)
안드로이드 설치 앱 기기별 FCM 토큰. company_id·member_id(회사 복합 FK), token(유일), platform('android'), app_version, created_at, last_sent_at.
RLS(강제): 본인 것만 보기·등록·삭제, 고치기 없음. 보내기는 서버(service role). 저장소 `app-downloads`(공개, APK만, 100MB) — 올리기는 서버만.
