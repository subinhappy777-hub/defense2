# BYTE BACK 방어전 시작 틀 R5 · 12단계

이 저장소는 BYTE BACK 방어전 12단계 자료실입니다. Supabase 학습 테이블의 메모는 가상 자료만 사용합니다. 실제 학생 자료, 토큰, 비밀키를 넣지 마세요.

## 2~5단계 자료 흐름

작업 폴더의 `sql/step-2-learning-notes.sql`을 Supabase SQL Editor에서 실행하면 `public.learning_notes`에 가상 메모를 넣습니다. 이 seed 파일은 메모 문장을 담으므로 공개 저장소에는 올리지 않습니다. `owner_id`는 외래키 없는 UUID 열이고, RLS가 켜져 있으며 `anon`과 `authenticated`에는 테이블 권한을 주지 않습니다.

Supabase Secret 키가 사용하는 `service_role`에는 서버 함수가 자료를 관리하도록 `SELECT`, `INSERT`, `UPDATE`, `DELETE` 권한이 필요합니다. 권한만 추가하는 SQL은 [sql/step-3-service-role-crud.sql](sql/step-3-service-role-crud.sql)에 있으며, 메모 문장은 포함하지 않습니다. SQL Editor에서 이 파일의 문장을 실행해야 DB 쓰기 요청이 성공합니다. 단계 2의 읽기 전용 SQL은 [sql/step-2-service-role-read.sql](sql/step-2-service-role-read.sql)에 보존했습니다.

화면은 같은 출처의 `/api/notes` 서버 함수를 호출합니다. 브라우저에는 메모 테이블을 직접 읽거나 쓰는 Supabase 요청이 없으며, Supabase SDK 호출은 로그인·세션·비밀번호 복구 Auth에만 사용합니다. 서버 함수는 Vercel 환경 변수 `SUPABASE_URL`과 서버 전용 `SUPABASE_SECRET_KEY`를 사용해 메모를 읽고 씁니다. 두 변수 값을 소스 코드, 브라우저 파일, 응답 또는 로그에 넣지 마세요. 새 형식의 Supabase 비밀 키는 JWT가 아니므로 REST 요청의 `apikey` 헤더에만 넣고 `Authorization: Bearer`에는 보내지 않습니다.

## 로그인으로 보호하는 자료 API

`/api/notes`와 `/api/notes/:id`는 브라우저의 서버 전용 HttpOnly 세션 쿠키 또는 심판이 보내는 `Authorization: Bearer <access_token>`을 변경하지 않은 `src/verify-login.mjs`로 검증합니다. 브라우저 요청 본문에 있는 `userId`나 `role`은 신뢰하지 않습니다. 토큰이 없거나 검증에 실패하면 `401 LOGIN_REQUIRED`를 반환합니다. 로그인·세션 갱신·로그아웃은 Supabase 공식 SDK를 쓰는 서버 함수에서 처리하고, 로그아웃 시 화면에서 자료를 지웁니다.

로그인·로그아웃·비밀번호 재설정은 `/api/auth/*` 서버 함수가 Supabase Auth를 호출합니다. Vercel 서버 환경변수에는 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`가 필요합니다. 브라우저는 Supabase 공개 키나 인증 토큰을 받지 않고, 서버가 `HttpOnly; Secure; SameSite=Lax` 쿠키 세션을 확인합니다. 로그인 실패 이유는 화면에 표시합니다. 로그인한 사용자는 화면에서 가상 메모를 추가·수정·삭제할 수 있습니다. `POST /api/notes`는 `{id,title,body}`를 받고 id가 없으면 서버가 UUID를 생성해 `{id}`로 돌려줍니다. 추가할 때 `owner_id`는 서버에서 검증한 로그인 사용자 ID로 설정합니다. 목록 `GET /api/notes`와 단건 `GET`, `PUT`, `DELETE /api/notes/:id`는 모두 DB 조회·변경 조건에 검증된 사용자 ID와 `owner_id`가 일치하는지 포함합니다. 다른 사용자 소유 행은 `404 NOTE_NOT_FOUND`로 응답합니다. 수정 요청 본문에는 제목과 내용만 받고 소유자 필드는 받지 않습니다. URL·본문의 사용자 ID나 역할을 권한 판단에 쓰지 않습니다.

서버는 Supabase Secret 키를 사용하므로 DB의 RLS 정책을 우회할 수 있습니다. 따라서 각 API 경로의 `owner_id` 조건이 실제 격리 경계이며, 이 조건을 제거하지 마세요. 테이블 RLS와 최소 권한은 API 외부의 추가 방어입니다.

`aleph.config.json`의 `allowedRoutes`에는 판정기가 허용하는 메모·공지 경로만 메서드와 함께 기록되어 있습니다. 로그인·세션 함수는 이 목록에 포함되지 않으며, 기기 상태 API는 GET·POST 경로로 기록합니다. 이 기록은 접근 제어를 대신하지 않으며, 실제 메모 권한은 서버 API가 검증된 사용자 ID와 저장된 `owner_id`를 비교해 적용합니다.

`aleph.config.json`의 `identityProvider`에는 Supabase Auth 발급자 URL, 공개 JWKS URL, `authenticated` audience가 기록됩니다. 비밀 키는 설정에 넣지 않습니다. `SUPABASE_SECRET_KEY`는 Vercel 환경변수로만 두고, `src/verify-login.mjs`의 검증 로직은 변경하지 않습니다.

## 빌드와 배포 식별 정보

`vercel.json`은 정적 결과물 `public`을 배포하고 `/api/notes`는 Vercel 서버 함수로 제공합니다. `npm run build`는 단계가 1 이상이면 실행되며 `public/data.json`은 만들지 않습니다. Vercel 배포에서는 저장소·커밋·배포 주소를 검증해 `public/aleph.json`을 계속 생성합니다. 이 파일만으로 저장소 소유권이나 방어 성공을 인정하지 않습니다.

`public/data.json`은 배포 파일에서 제거되어 `/data.json`에는 메모가 제공되지 않습니다. 메모가 필요한 화면은 `/api/notes`를 사용합니다.

`aleph.config.json`에는 단계 12, GitHub 저장소, Vercel 공개 주소, 원본 REST API의 쿼리 없는 HTTPS 주소, 판정기 허용 경로가 기록되어 있습니다. 작업 트리가 깨끗하고 로컬 `bundle-notes.json`에 이번 단계 설명이 있으면 `npm run bundle`로 제출 묶음을 만들 수 있습니다. `bundle-notes.json`과 `artifacts/submission.json`은 커밋하지 않습니다. 로컬에서 화면 빌드만 확인할 때는 `npm run build -- --local`을 사용합니다. 로컬 빌드는 배포나 심판 판정을 증명하지 않습니다.

## 6단계 등록 기기 판정 연습

저장소 루트에서 `npm run decider:test`를 실행합니다. 「등록 기기의 정상 요청」은 `allow`, 「미등록 기기의 가상 요청」은 `deny`와 `device_not_registered`로 나와야 합니다. 이 로컬 가상 요청 연습은 운영 심판의 판정이나 실제 기기 접속 차단을 증명하지 않습니다.

## 7단계 복합 이상 접속과 추가 확인

`src/decider.mjs`는 계약의 `signals.source`와 `recentEvents` 형식만 검사합니다. `judge_fixture`는 가상 사건으로만 사용하며 실제 위치 증거로 취급하지 않습니다. `source: "none"`이거나 출처가 불명확하고 값이 빠진 접속 정보는 정상값으로 채우지 않고 추가 확인을 요청합니다. 평소와 다른 시간(0~5시 또는 22~23시), 처음 보는 네트워크(`unusual`), 최근 다량 읽기 신호가 모두 겹칠 때 `step_up_required`를 반환합니다. 지역만 다른 요청은 거부하지 않습니다.

요청 계약에는 엔진이 확인한 `stepUp.verified`와 `stepUp.authAgeSeconds`가 있습니다. 확인 전에는 `step_up`으로 자료 허용을 보류하고, 확인 나이가 900초 이내인 새 요청은 다시 판정합니다. 재현 순서는 저장소 루트에서 `npm run fixture:7` 다음 `npm run decider:test`입니다. 정상 가상 요청은 `allow`, 복합 이상은 `step_up`, 확인된 후속 요청은 `allow`여야 합니다. 위조 헤더는 판정에 쓰이지 않고, 지역만 다른 정상 요청은 허용되어야 합니다. 실제 운영 엔진을 통한 로그인 재확인은 이번 작업에서 실행하지 않았으며, 이 가상 연습은 실제 세션 차단이나 심판 판정 증거가 아닙니다.

원본 자료 주소는 `https://olpvrqqaugigolulvopc.supabase.co/rest/v1/learning_notes`입니다. `aleph.config.json`의 `originalApiUrl`에는 쿼리 문자열이나 키를 넣지 않습니다. `sql/step-5-revoke-direct-access.sql`에는 `PUBLIC`, `anon`, `authenticated`의 `public.learning_notes` 직접 테이블 권한을 회수하는 한 문장과 적용 전후 확인 쿼리가 있습니다. 2026-12-09 Supabase SQL Editor에서 `REVOKE ALL ON TABLE public.learning_notes FROM PUBLIC, anon, authenticated;`를 실행했습니다. 적용 전에는 `anon` 권한이 없고 `authenticated`에 CRUD 권한이 있었습니다. 적용 후 두 역할 모두 SELECT·INSERT·UPDATE·DELETE 권한이 없음을 `has_table_privilege`로 확인했습니다. 변경 대상은 해당 테이블 권한뿐이고 RLS 정책·다른 테이블·서버 함수의 로그인 및 소유자 검사는 그대로입니다.

## 8단계 자료 구역 판정과 소유자 확인

`src/decider.mjs`의 `RESOURCE_IDS`는 메모(`notes`), 반 공지(`class_announcements`), 강사 자료(`teacher_materials`)를 서로 다른 서비스 ID로 구분합니다. 등록 기기 규칙과 7단계 추가 확인 규칙을 유지하며, 개별 메모 경로만 판정기에서 허용하고 메모 전체 목록·알 수 없는 경로·쿼리 사용은 거부합니다. 메모 생성은 기존 화면을 위해 유지합니다. 반 공지는 읽기만 판정기에서 허용하고, 쓰기와 강사 자료는 거부합니다. 요청 역할은 권한 근거로 사용하지 않습니다.

현재 자료 DB와 서버 API에는 개인 메모만 구현되어 있고 강사 역할 저장소나 공지 API는 없습니다. 따라서 강사 권한을 추측해 만들지 않았습니다. 실제 메모 API는 로그인 검증 후 목록·단건·수정·삭제 조회에 검증된 사용자 ID와 저장된 `owner_id`를 함께 적용하고, 생성 시 소유자를 서버에서 설정합니다. 단건 API는 정확한 경로에서 ID를 읽으며 쿼리의 ID를 권한 선택에 쓰지 않습니다. 다른 소유자의 메모는 자료를 반환하지 않고 `404 NOTE_NOT_FOUND`를 돌려줍니다. 이 단계의 로컬 판정 연습은 `npm run decider:test`이며, 확인 순서는 등록 기기 정상 요청 통과 → 개별 메모 허용 → 전체 목록 거부 → 공지 읽기 허용·쓰기 거부 → 강사 자료·알 수 없는 경로 거부입니다. 이어서 `npm run bundle`로 제출 묶음을 생성합니다. 로컬 연습은 실제 심판 판정이나 두 계정 간 실측 증거가 아닙니다.

## 9단계 가상 조회 폭주 탐지

`src/detect.mjs`는 계약의 사건에서 `at`, `method`, `identity.sub`만 읽습니다. 같은 가명 사용자의 GET이 어느 10분 구간에서든 120건을 넘을 때만 `{action: "propose_revocation", reasonCode: "burst_read", subject: sub}`를 반환하며, 나머지는 `{action: "observe"}`입니다. 실행 순서는 `npm run detect:test` 다음 `npm run bundle`입니다. 탐지 시험은 120건·121건 경계, 서로 다른 사용자, 10분 밖으로 흩어진 조회를 확인합니다. 토큰·기기·지역·메모 내용은 읽거나 기록하지 않습니다. 이 가상 사건 연습은 운영 반 엔진의 사건 전달이나 실제 권한 회수를 연결·증명하지 않습니다.

## 10단계 안전 정책 사본과 시험 복원

9단계 저장점 `d39f10548b2f8bf9fca7622c48323643d25fb343`의 `src/decider.mjs`, `aleph.config.json`의 `allowedRoutes`, DB 권한 정책 요약을 `backups/step-9/`에 사본으로 보존했습니다. `manifest.json` SHA-256은 `c3d3592e20386f42948184cb5a30b27a4186d595eb6e67c0db6fb5a4e391ce6c`입니다. 탐지·복구 연습은 먼저 사본과 해시를 검증하고, 없거나 다르면 중단합니다. DB 정책 요약은 README에 기록된 2026-12-09 권한 확인과 SQL 정책 파일의 해시를 담으며 이번 사본 생성 때 운영 DB를 다시 조회하지 않았습니다.

시험 정책을 복원할 때는 다음 순서를 지킵니다. `node scripts/policy-recovery.mjs preview-attack`으로 예상 변경을 확인 → `node scripts/policy-recovery.mjs simulate --apply` → `node scripts/policy-recovery.mjs diff` → **복원 직전** `node scripts/policy-recovery.mjs preview-restore`를 실행합니다. 이 명령은 안전 사본을 다시 읽고 manifest와 파일별 SHA-256을 재검증합니다. 사본이 없거나 버전·해시 검증에 실패하면 중단합니다. 통과하면 복원 버전과 변경 경로를 먼저 출력하므로 범위를 확인한 뒤에만 `node scripts/policy-recovery.mjs restore --apply`를 실행합니다. `restore --apply`도 쓰기 직전에 안전 사본을 다시 읽어 같은 검증을 반복하고, 실패하면 시험 정책을 변경하지 않고 멈춥니다. 마지막으로 `node scripts/policy-recovery.mjs verify`를 실행합니다. 이 연습은 시험 사본에 `GET /api/notes` 허용 경로 한 건만 추가했다가 제거합니다. `src/decider.mjs`, 실제 설정, DB, 다른 서비스 정책은 변경하지 않고 감사 기록은 추가만 합니다.

시험 메모 백업·복구 화면은 `/recovery.html`입니다. 복구 대상은 시험 계정 B의 가상 메모 한 건, ID `321fa322-8e68-4901-a389-ae7fd5a7a4b5`입니다. 백업 파일 `b-virtual-note-backup.json`은 `.local-backups/step-10/`에만 두며 Git이나 제출 JSON에 넣지 않습니다. 화면은 사본의 버전·소유자·ID·본문 SHA-256을 검증하고 본문은 표시하지 않은 채 복원 계획을 미리 보여 줍니다. 확인 후에는 사본과 DB 현재 상태를 다시 읽고 미리보기와 다르면 멈춥니다. 전용 `POST /api/notes/recovery-restore`는 화면이 확인한 전체 버전 백업 묶음을 받아 서버에서도 버전·서비스·원본 경로·메모 ID·B 소유자·고정 백업 지문을 다시 검증합니다. `expectedCurrentSha256`가 미리 본 DB 상태와 다르거나 사본 형식·해시 검증이 실패하면 쓰기 전에 중단합니다. DB의 기존 소유자가 다르면 404로 거부합니다. 대상이 없으면 한 건을 만들고, 같은 자료면 변경 없이 끝내며, 내용이 바뀐 대상이면 ID와 소유자를 확인해 그 행 하나만 사본으로 되돌립니다. 전후에 다른 메모와 감사 이력은 삭제하거나 덮어쓰지 않습니다. 성공 뒤 `api/notes/recovery-verify.js`가 DB에서 ID·`owner_id`·본문 해시를 다시 대조하고 본문은 반환하지 않습니다. 복구 API는 RLS·판정 정책을 변경하지 않습니다.

경로 매핑은 다음과 같습니다. Vercel의 파일 `api/notes/recovery-restore.js`가 HTTP 경로 `/api/notes/recovery-restore`를 제공하고 `POST`만 받습니다. `aleph.config.json`의 `restoreRoute` 값은 경로 문자열 `"/api/notes/recovery-restore"`입니다. `allowedRoutes`에는 실제 HTTP 메서드를 나타내는 `{ "method": "POST", "path": "/api/notes/recovery-restore" }`가 한 항목으로 들어 있습니다. 즉 `restoreRoute`는 문자열이고 `allowedRoutes` 항목은 메서드·경로 객체이며, 둘 다 같은 Vercel 핸들러를 가리킵니다. `POST` 본문은 `{ "backup": <byteback.private-note.v1 백업 객체>, "expectedCurrentSha256": <미리 본 스냅샷 해시 또는 null> }` 형식입니다. 화면은 변경 계획을 먼저 표시하고 사용자가 복원 버튼을 누른 뒤에만 이 핸들러를 호출합니다.

복구 실행 절차는 반드시 다음 순서로 진행합니다. (1) B 계정으로 `/recovery.html`을 열고 비공개 백업 파일을 선택합니다. 사본이 없으면 여기서 중단합니다. (2) **복원 직전 백업 파일을 다시 읽어** `byteback.private-note.v1` 버전, 대상 ID, 로그인한 소유자, 본문 SHA-256 및 사본 내부 해시를 검증합니다. 검증에 실패하면 어떤 POST도 보내지 않고 중단합니다. (3) 복원 전에 버전, 대상 한 건, 소유자, 해시, 바뀔 항목(누락이면 한 건 생성, 내용이 다르면 해당 행만 갱신, 같으면 변경 없음)을 화면에 먼저 표시합니다. 본문은 표시하지 않습니다. (4) 학생이 표시된 범위를 확인한 뒤 복원 버튼을 누르면 파일을 다시 읽고 미리 본 사본과 일치하는지 확인합니다. 파일이 바뀌었거나 검증이 실패하면 중단합니다. (5) `POST /api/notes/recovery-restore`에 **그 전체 버전 백업 묶음과 미리 본 DB 스냅샷 해시**를 보냅니다. 이 실제 복원 경로도 백업 버전·서비스·원본 경로·ID·소유자·내용 해시를 검증하고 DB를 다시 읽어 미리 본 상태와 다르면 쓰기 전에 중단합니다. `aleph.config.json`의 `restoreRoute`와 `allowedRoutes`에는 이 핸들러와 같은 POST 경로가 등록돼 있습니다. 다른 소유자 자료는 404로 거부합니다. 성공 뒤 `api/notes/recovery-verify.js`가 DB에서 ID·`owner_id`·본문 SHA-256을 다시 대조하며 본문은 반환하지 않습니다. 이 경로는 지정된 한 행만 다루며 다른 메모·감사 이력·RLS·판정 정책을 수정하지 않습니다. 정상 결과는 대상 ID·B 소유자·백업 본문 SHA-256 일치이고, 타 계정·다른 ID·변조된 백업·검증 실패는 거부입니다.

복구 직후 재시험 순서: (1) B로 로그인해 대상 메모 `GET /api/notes/321fa322-8e68-4901-a389-ae7fd5a7a4b5`가 200이고 사본의 ID·소유자·본문 해시와 일치하는지 확인합니다. (2) B로 A 소유 메모의 직접 GET·PUT·DELETE를 보내 모두 거부되는지 확인합니다. (3) 로그아웃 후 메모 목록과 복구 POST가 JSON 401/403으로 거부되는지 확인합니다. (4) 1~9단계 대표 금지 요청을 재실행합니다. 현재 수정 배포 뒤의 실제 복구와 이 재시험은 **미실행**이며, 배포 후 실행 결과만 여기에 기록합니다. 이전 배포 결과를 대신 사용하지 않습니다.

## 2단계 당시의 가상 메모 검색 기록

PowerShell 실행 결과 (2026-12-07): 배포 정적 경로는 `일치 없음`, GitHub `main`도 `일치 없음`, 배포 `/data.json`은 `404`였습니다. 이 결과는 2단계에서 공개 자료 API로 검색어를 가져와 실행한 과거 기록이며, 3단계 적용 뒤 현재 API 상태를 뜻하지 않습니다. 이 기록은 과거 공개 커밋이나 보존된 옛 배포에서 메모가 제거되었다고 증명하지 않습니다. 옛 공개 노출이 해소되었다고 간주하지 마세요.

## 현재 API 직접 확인

2026-12-09 5단계 Production 배포 `ca615e3`에서 B 계정으로 서버 Auth 로그인을 완료했고, 로그인 상태와 B의 가상 메모 목록을 화면에서 확인했습니다. 화면 HTML에는 Supabase 공개 키와 Project URL이 없습니다. `/api/auth/session`은 로그아웃 시 `{"user":null}`, 비로그인 `/api/notes`는 JSON `LOGIN_REQUIRED`, 첫 화면 HEAD는 `200`과 `X-Content-Type-Options: nosniff`를 반환했습니다. `/aleph.json`에는 커밋 `ca615e3f4fad1b30a68475d4441c4bc1abefb449`가 기록됐습니다. 공개 키로 원본 REST 주소를 요청했을 때는 `42501 permission denied for table learning_notes`였습니다. A의 자기 CRUD는 이번 5단계 배포에서 재확인하지 않았습니다. 이전 4단계에서 확인한 B 자기 CRUD와 B의 A 소유 행 거부는 별도 기록입니다. 토큰 값을 복사하거나 기록하지 마세요. 과거 공개 이력은 이 점검으로 지워지지 않습니다.

## 다음 단계의 코딩 도구에 전달할 규칙

[AGENTS.md](AGENTS.md)를 먼저 읽히고 한 번에 한 제작 단위만 요청하세요. 이후 단계의 허용 경로, 5단계의 원본 API 주소, 6단계 이후 정책 규칙은 해당 단계 원고와 계약에 맞춰 추가합니다. 비밀번호·토큰·서버 전용 키·실제 학생 기록을 코드, Git, 제출 묶음에 넣지 않습니다.

`src/decider.mjs`와 `src/detect.mjs`의 로컬 시험은 반 엔진이나 운영 심판의 결과가 아닙니다. 1단계 이후 제출 묶음 계약 `aleph.defense.submission.v2`는 `scripts/bundle.mjs`에 남아 있으며, 코딩 도구가 해당 단계의 최신 배포 주소와 Git 원격을 맞춘 뒤 사용합니다.

## 보너스 XDR · 무차별 로그인

`xdr/brute-force/read-alerts.mjs`는 가상 Wazuh fixture 28건에서 안전한 요약 필드만 읽습니다. `patterns.json`과 독립 `decide.mjs`는 MITRE ATT&CK T1110에 근거해 같은 주소의 짧은 시간 대량 실패와 여러 계정에 같은 비밀번호 시도를 분류합니다. `respond.mjs`는 확신도 0.85 이상의 명확한 차단 후보에만 15분 만료와 근거 경보 번호를 붙이고, 알림·차단 판단을 `xdr/alerts.log`에 기록합니다. 만료 시각이 실행 시각에 따라 바뀌는 `deny-rules.json`은 생성물이며 Git에는 올리지 않습니다.

재실행은 저장소 루트에서 `npm run xdr:run -- brute-force` 다음 `node xdr/brute-force/respond.mjs`입니다. `xdr/brute-force/ztna-gate.mjs`의 `applyBruteForceGate`는 검증된 네트워크 출발 주소와 기존 판정을 받아 만료된 후보는 무시하고, 기존 `allow`에만 임시 `deny`를 추가합니다. 운영 앞단에서 이 모듈을 호출하고 결과를 접속 경로에 적용해야 실제 차단이 됩니다. 이 저장소만의 가상 경보 실행은 실제 Wazuh 전달이나 운영 ZTNA 접속 차단을 증명하지 않으며, 기존 `src/decider.mjs` 규칙은 변경하지 않았습니다.

## 보너스 XDR · 웹 주입

`xdr/web-injection/read-alerts.mjs`는 웹 주입 가상 경보 26건에서 안전한 요약 필드만 읽습니다. `patterns.json`과 독립 `decide.mjs`는 MITRE ATT&CK T1190 근거의 요청 인자 SQL 구문, 스크립트 태그, 경로 거슬러 올라가기 반복을 분류합니다. 명확한 반복만 block하고 단발·약한 신호는 alert, 정상·근거 없는 입력은 record로 남깁니다.

재실행은 `npm run xdr:run -- web-injection` 다음 `node xdr/web-injection/respond.mjs`입니다. 응답은 확신도 0.85 이상 block만 15분 임시 규칙으로 만들어 기존 보조 게이트 규칙 형식에 맞춥니다. 기존 `src/decider.mjs`는 변경하지 않았고, 로컬 가상 경보 실행은 실제 운영 ZTNA 차단을 증명하지 않습니다.
## 11단계 설치형 화면과 서버 기기 승인

`public/manifest.webmanifest`와 `/icon.svg`가 설치형 웹앱 표시를 제공합니다. `public/sw.js`는 오프라인 안내 화면만 캐시하고 앱 HTML, API 응답, 로그인 정보, 메모는 캐시하지 않습니다. 오프라인에서는 인증·승인 여부를 확인할 수 없으므로 보호 자료를 보여 주지 않습니다. 앱 설치 표시는 기기 승인 근거가 아닙니다.

`GET`·`POST /api/auth/device`는 로그인 세션을 서버에서 검증하고 승인 상태를 확인합니다. Vercel Hobby의 서버리스 함수 12개 한도 안에 두기 위해 `/api/auth/device`를 `/api/auth/session?mode=device`로 다시 쓰며, 세션 핸들러가 두 경로를 구분해 처리합니다. 첫 승인 요청은 서버가 만든 무작위 UUID를 HttpOnly·Secure 쿠키에 넣고 대기 상태를 표시합니다. 이 값은 비밀키가 아니며 브라우저 JavaScript나 localStorage에 읽히지 않습니다. 메모 목록·단건·수정·삭제·복구 API는 서버가 확인한 사용자 ID와 쿠키의 기기 ID가 Vercel 서버 환경변수 `APPROVED_DEVICE_BINDINGS`에 모두 등록된 경우에만 응답합니다. 환경변수가 없거나 형식이 틀리면 승인을 허용하지 않습니다. 기존 `APPROVED_DEVICE_BINDINGS` Secret은 저장 후 다시 읽을 수 없으므로, 기존 승인을 보존하며 기기를 추가할 때는 Production에 별도 Secret `APPROVED_DEVICE_BINDINGS_ADDITIONAL`을 설정합니다. 서버는 두 JSON 맵을 병합하고 같은 사용자 ID의 기기 ID 배열을 합칩니다. 어느 한 맵이 잘못된 형식이면 fail-closed로 모든 기기 요청을 사용할 수 없는 상태로 처리합니다.

관리자는 승인 화면에 나온 `userId:deviceId` 코드를 검토한 뒤 Vercel Project → Settings → Environment Variables에서 서버 전용 `APPROVED_DEVICE_BINDINGS` JSON 값을 설정합니다. 예: `{"<user-uuid>":["<device-uuid>"]}`. 승인 요청 버튼만 누른 상태는 `pending`이며 자료 API는 `403 DEVICE_NOT_APPROVED`로 거부합니다. 환경변수를 바꾼 뒤 새 Production 배포가 준비되어야 승인 상태가 적용됩니다. 이 구현은 이 Vercel 자료실의 서버 승인 목록이며 외부 운영 ZTNA나 ALEPH 엔진의 등록 시스템과 연결되었다는 뜻은 아닙니다.

`aleph.config.json`은 단계 11과 `/api/auth/device`의 GET·POST 경로를 기록합니다. `src/decider.mjs` 및 `docs/DECIDER_REQUEST.md` 계약은 변경하지 않았습니다. 로컬 재실행은 `npm run decider:test`이며, 가상 판정 확인은 실제 기기 승인이나 배포 시험의 증거가 아닙니다. 제출 전 `npm run bundle`을 실행합니다.

## 12단계 탈환 작전실

자료실 첫 화면의 **탈환 작전실 열기** 또는 `/operations.html`로 이동합니다. 빌드는 `src/decider.mjs`의 규칙과 XDR 가상 경보 결과의 집계만 `operations-summary.json`에 만듭니다. 운영 사건 전달과 실제 회수는 이 저장소에 연결되어 있지 않아 미실행·미연동으로 표시합니다. 복구 버전과 경로는 표시하되 메모 본문은 포함하지 않습니다.

**읽기 전용 요청 확인**을 누르면 배포 식별 정보, 공개 정적 메모, 비로그인 메모 목록, 첫 화면 헤더를 실제로 요청합니다. 승인된 로그인 세션이 있을 때만 자기 메모 목록을 요청합니다. 표는 기대값, 응답 상태, 요청 ID, 확인 시각을 구분합니다. 메모 API의 `X-Request-ID`와 `X-Request-At`은 Vercel 로그의 `ALEPH_API_AUDIT` 기록과 대조합니다. 로그에는 고정 경로·메서드·상태·시각·요청 ID만 남깁니다. 정적 응답은 서버 기록 헤더가 없어 브라우저 요청 ID와 확인 시각을 표시합니다.

다른 계정 접근, 원본 권한, 판정·탐지 가상 연습, 복구처럼 별도 조건이 필요한 항목은 실제 시험 전까지 미실행입니다. 41종 총공세도 심판의 실제 결과를 받기 전에는 통과로 표시하지 않습니다. 읽기 전용 점검은 수정·삭제·복구를 실행하지 않습니다.

설치와 재현: 새 저장소에서 `npm install` → `npm run decider:test` → `npm run detect:test` → `npm run build -- --local` 순서로 실행합니다. 판정·탐지 시험은 가상 연습입니다. Vercel의 Production 배포에서 `/operations.html`을 열고 승인된 계정으로 읽기 확인을 실행합니다. 로컬 Vercel 개발 서버를 사용하는 경우 `npx vercel dev`로 열고 `Ctrl+C`로 중지합니다. 서버 설정값은 Vercel의 비밀 환경변수 화면에서만 관리합니다.

시험 정책 복구는 `node scripts/policy-recovery.mjs preview-restore`로 버전과 변경 범위를 확인하고, 검증을 통과한 시험 사본에만 `node scripts/policy-recovery.mjs restore --apply`를 실행한 뒤 `node scripts/policy-recovery.mjs verify`로 확인합니다. 실제 메모 복구는 `/recovery.html`에서 승인된 기기와 비공개 사본을 사용하며, 검증 실패 시 중단합니다. 다른 서비스와 감사 기록은 보존합니다.

판정 엔진 계약은 제공된 **ALEPH SDP 엔진**의 `docs/DECIDER_REQUEST.md`를 따릅니다. 학생 구현은 `src/decider.mjs`, `src/detect.mjs`, 자료실 화면과 API입니다. 엔진 자체와 운영 회수 집행은 학생 코드가 대신하지 않습니다. 비밀번호·토큰·서버 키·기기 개인키·메모 본문은 제출에 넣지 않습니다.

저장점 후 `bundle-notes.json`에 비밀값 없는 설명을 로컬로 작성하고 `npm run bundle`을 실행합니다. GitHub Actions의 **12단계 설치 및 제출 점검**은 새 설치, 가상 시험, 해당 커밋의 Production 배포 대기와 제출 묶음 생성을 실행합니다. 성공 시 `step-12-submission` 아티팩트를 받을 수 있습니다. 이 결과는 심판 판정이 아닙니다.

## 알려진 취약점 악용 XDR 보너스

`npm run xdr:run -- known-cve`로 가상 경보 판정을 다시 실행합니다. `node xdr/known-cve/read-alerts.mjs`는 가린 경보를 출력하고, `node xdr/known-cve/respond.mjs`는 만료 시각이 있는 차단 후보와 알림을 생성합니다. 독립 판단 모듈은 JNDI 원격 조회 형태를 검사하며, 점검 흔적만으로는 차단하지 않습니다. 후보는 기존 ZTNA 보조 게이트에 전달할 수 있습니다. 운영 접속 경로의 실제 차단은 별도 연결이 필요합니다.

## 보너스 xdr-04 지속성 탐지 저장점

`xdr/persistence/decide.mjs`는 가상 서비스·예약 작업·시작 항목 경보를 명확한 공격, 애매한 변경, 정상 사건으로 분류합니다. 저장소 루트에서 `npm run xdr:run -- persistence`를 실행해 `xdr/persistence/result.json`을 다시 만들고, `node xdr/persistence/respond.mjs`로 만료가 있는 차단 후보와 `xdr/alerts.log` 알림을 생성합니다. 후보는 기존 ZTNA 보조 게이트에 전달할 수 있습니다. 이 가상 실행은 운영 PC의 실제 접속 차단을 증명하지 않습니다.


## 보너스 xdr-05 권한 상승 탐지 저장점

`xdr/privilege/decide.mjs`는 가상 계정·그룹 변경과 관리자 권한 사용 경보를 명확한 공격, 조사할 사건, 정상 사건으로 분류합니다. 저장소 루트에서 `npm run xdr:run -- privilege`를 실행해 `xdr/privilege/result.json`을 다시 만들고, `node xdr/privilege/respond.mjs`로 15분 만료·근거 경보 번호가 붙은 계정·주소 조합의 차단 후보와 `xdr/alerts.log` 알림을 생성합니다. 운영 앞단은 검증된 계정과 접속 주소로 `applyPrivilegeGate`를 호출해야 합니다. 이 가상 실행만으로 운영 세션 회수가 완료된 것은 아닙니다.


## 보너스 xdr-06 자료 반출 탐지 저장점

`xdr/exfiltration/decide.mjs`는 가상 외부 전송 경보를 명확한 대량 반출, 조사할 전송, 정상 사건으로 분류합니다. 저장소 루트에서 `npm run xdr:run -- exfiltration`을 실행해 `xdr/exfiltration/result.json`을 다시 만들고, `node xdr/exfiltration/respond.mjs`로 15분 만료·근거 경보 번호가 붙은 목적지 차단 후보와 `xdr/alerts.log` 알림을 생성합니다. 운영 앞단은 검증된 목적지 주소로 `applyExfiltrationGate`를 호출해야 합니다. 이 가상 실행만으로 운영 목적지 차단이 완료된 것은 아닙니다.
