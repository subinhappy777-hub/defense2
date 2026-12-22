# 케셰브 학생 실행 설명서와 구성도

## 목적과 현재 범위

케셰브는 직원 본인의 계정·기기·세션, 업무 앱 접근 판정, 최근 보안 기록과 XDR 경보를 보여 주는 로컬 웹앱입니다. 학생 코드는 제공 서버가 전달한 자료를 화면에 표시합니다. AI 설명은 참고 정보이고 제안만으로 조치가 실행되지 않습니다. OSV는 조회 범위에서 알려진 취약점을 찾는 자료이며 결과가 없어도 안전을 보증하지 않습니다.

이 문서는 저장소 `C:\Users\User\Documents\ChatGPT\desfense1`의 `on-client` 폴더와 시작 틀 `0.2.21`을 기준으로 작성했습니다. 포털이 안내하는 최신 시작 틀은 `0.2.22`이므로, 실제 AI 계정 연결에 그 판이 필요하면 기존 학생 파일과 Git 기록을 보존하는 공식 업데이트 절차를 따릅니다. 기존 폴더 위에 ZIP을 덮어쓰지 않습니다.

| 항목 | 파일 또는 확인된 값 |
|---|---|
| 프로젝트 최상위 | `C:\Users\User\Documents\ChatGPT\desfense1` |
| 앱 폴더 | `on-client` |
| 학생 화면 함수 | `on-client/student/extension.mjs` |
| 제공 브라우저 화면 | `on-client/public/index.html`, `on-client/public/app.js` |
| 제공 로컬 서버 | `on-client/src/server.mjs` |
| 실행 도구 | `on-client/tools/start-alekov.ps1` |
| 설정 견본 | `on-client/.env.example` (비밀값 없음) |
| 패키지 정의 | `on-client/package.json`: 버전 `0.2.21`, 외부 npm 의존성 없음 |
| 잠금 파일 | `on-client/package-lock.json`은 현재 없음. 저장소 최상위의 잠금 파일은 이전 자료실 프로젝트용이므로 케셰브 설치 버전 근거로 쓰지 않음 |
| Node.js | 이 PC에서 `node --version`으로 `v24.22.3` 확인. `package.json`의 기준은 `24.19.0`; 실행 도구는 22~24를 허용 |

## 설치·실행·종료

Windows PowerShell과 Node.js 22~24가 필요합니다. 이 `on-client` 패키지에는 외부 npm 의존성이 없어 별도 패키지 설치 명령은 필요하지 않습니다. 개인 인증서·토큰·서버 키는 프로젝트나 Git에 넣지 않습니다.

1. 파일 탐색기에서 `C:\Users\User\Documents\ChatGPT\desfense1\on-client`를 열고 주소창에 `powershell`을 입력해 **새 PowerShell 창**을 엽니다.
2. 같은 창에서 버전과 문법을 확인합니다.

   ```powershell
   node --version
   node --check student/extension.mjs
   ```

3. 같은 앱 폴더에서 실행합니다.

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1
   ```

4. 실행 도구가 `계정 연결 준비가 끝났습니다`와 `케셰브가 켜졌습니다. 브라우저에서 http://127.0.0.1:5189/ 을 여세요.`를 출력하고 HTTP 200을 확인하면 브라우저에서 `http://127.0.0.1:5189/`를 엽니다. 이 신호는 **로컬 서버 응답**이며 AI·SDP 연결 성공이나 앱 접근 허용을 뜻하지 않습니다.
5. 「보호 현황」, 「업무 앱」, 「보안 기록」을 각각 열어 현재 상태를 봅니다. 연결이 없으면 `연결 없음` 또는 확인 불가를 그대로 기록합니다.
6. 종료할 때 실행한 PowerShell 창에서 `Ctrl+C`를 누릅니다. 다시 실행할 때는 새 PowerShell 창을 앱 폴더에서 열고 3번 명령을 다시 실행합니다. `-Background`로 켠 경우에만 실행 도구가 알려 준 해당 프로세스를 작업 관리자에서 종료합니다.

`5189` 포트가 이미 사용 중이면 다른 프로그램을 종료하지 않고 `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\start-alekov.ps1 -Port 5190`으로 실행한 뒤 브라우저도 `http://127.0.0.1:5190/`로 엽니다. `npm start`와 `-Demo`는 계정 연결 확인 절차를 대체하지 않습니다. 예제 화면은 실제 계정·SDP·AI 결과가 아닙니다.

## 글로 쓴 시스템 구성도

```mermaid
flowchart LR
  Browser[브라우저: public/index.html, public/app.js] -->|로컬 HTTP| Server[제공 로컬 서버: src/server.mjs]
  Server -->|제공 어댑터, 연결 시에만| SDP[접근 제어 서버와 XDR 감사 기록]
  Server -->|승인·연결 시에만| AI[AI 게이트웨이]
  Server -->|허용된 공개 패키지 조회 시에만| OSV[OSV 공개 취약점 정보]
  Server -->|검증된 응답| Browser
  Browser -->|입력 자료 전달| Student[학생 화면: student/extension.mjs]
```

브라우저의 `public/app.js`가 제공 API 요청과 새로고침·취소를 처리하고, `student/extension.mjs`의 `createStudentView`가 받은 값으로 DOM을 만듭니다. 학생 함수는 SDP, AI 게이트웨이 또는 OSV에 직접 요청하지 않습니다. SDP 접근 제어 서버·XDR 기록과 AI 게이트웨이 연결은 각각 담당자 설정과 승인 상태에 달려 있습니다. 기본 로컬 실행에서 연결되지 않았으면 그 결과를 미확인으로 표시합니다. `src/server.mjs`의 주요 경로는 `GET /api/me`, `/api/apps`, `/api/events`, `/api/devices`, `/api/sessions`, `/api/vulnerabilities`, `POST /api/ai/check`, `/api/ai/explain`, `/api/actions/prepare`, `/api/actions/execute`, `/api/actions/result`입니다. 조치 경로는 현재 기록에 지원 조치가 없으면 실행되지 않습니다.

## 구현 경계와 확인 기록

| 영역 | 학생 작성 부분 | 제공 코드가 맡는 부분 | 확인 상태 |
|---|---|---|---|
| 13~16단계 | `renderIdentity`, `renderDecision`, `renderEvents`, `renderStatus` | 인증, 업무 앱 판정, 기록·상태 API, 화면 메뉴 | 제출 코드의 공식 검토 통과. 실제 회사 서버 연결은 미확인 |
| 17~19단계 | `renderAiConnection`, `renderExplanation`, `renderAction` | AI 연결·설명 호출, 조치 준비·사람 확인·서버 전달·결과 재조회 | 제출 코드의 공식 검토 통과. 실제 AI 호출과 보안 조치 효과는 미확인 |
| 20단계 | `renderVulnerabilities` | `GET /api/vulnerabilities`, 잠금 파일·설치 메타데이터 검증, 허용된 OSV 조회 | 제출 코드의 공식 검토 통과. 실제 OSV 결과와 설치 버전 대조는 미확인 |
| 21단계 | 이 학생 설명서와 README 연결 안내 | 실행 도구, 로컬 서버, 포털의 커밋 원문 검토 | 문서·코드 일치 여부를 검토 중; 공식 21단계 판정은 별도 확인 |

새 PowerShell 프로세스에서 `node --check student/extension.mjs`는 오류 없이 끝났습니다. `start-alekov.ps1`을 실행하자 `계정 연결 준비가 끝났습니다`, `케셰브가 켜졌습니다`, `서버가 응답한 것만 확인했습니다`가 출력됐습니다. 이어 `Ctrl+C`로 실행 세션을 종료했습니다. 별도 터미널에서 보낸 HTTP 확인 요청은 시간 초과여서 브라우저의 실제 표시와 메뉴 조작은 **미확인**입니다. 첫 자동화 터미널은 시작 신호 직후 콘솔 출력 오류로 끝났고, 일반 출력 방식의 재실행에서 위 시작 신호를 확인했습니다. 이 PC의 현재 셸에서는 `npm` 명령을 찾지 못해 `npm run check`는 실행되지 않았습니다.

단계별 모의 입력 점검은 실행했지만 실제 계정·연동 시스템 결과가 아닙니다. 포털의 13~20단계 통과는 제출 커밋 원문을 읽은 **코드 판정**이며 로컬 실행·운영 접속·조치 효과를 인증하지 않습니다. 다른 PC의 새 설치와 실제 AI·SDP·OSV 연결도 미확인입니다.

## 오류별 확인 순서

| 보이는 상태·오류 | 먼저 확인할 것 | 다음 행동 |
|---|---|---|
| `Node.js 가 없습니다` 또는 지원 버전 외 | `node --version` | Node.js 22~24를 준비하고 새 PowerShell에서 실행 도구 재실행 |
| `포트 5189 를 다른 프로그램이 쓰고 있습니다` | 현재 명령의 `-Port` 값 | 다른 포트(`-Port 5190`)로 실행하고 같은 포트의 브라우저 주소 사용 |
| `NATIVE_HOST_DISABLED` | `npm start`, `-Demo`, `-NoNativeHost`로 실행했는지 | 실행 창을 끄고 `start-alekov.ps1`로 다시 켬. 계속되면 공식 시작 틀 업데이트 안내 확인 |
| `연결 없음`, `확인 불가` | 실제 계정·SDP 연결 여부와 현재 화면 상태 | 성공으로 바꾸지 않고 담당자 설정·승인 상태 확인. 자격 값은 문서나 채팅에 쓰지 않음 |
| `조회 실패`, `CONTRACT_MISMATCH` | 어떤 자원(`/api/events`, `/api/vulnerabilities` 등)이 실패했는지 | 이전 자료를 현재 결과로 보지 않고 화면의 「다시 불러오기」 또는 「설치 패키지 조회」를 직접 누름 |
| `not_configured`, `not_checked`, `unverifiable`, `partial` | 전체 조회 상태와 `checkedAt`, 확인된 패키지 항목 | 미조회·부분 실패를 취약점 없음으로 해석하지 않음. 대상 경로와 허용 패키지 설정은 담당자에게 확인 |
| `unknown` 조치 결과 | 사건·대상·요청 ID와 영수증 버전 | 집행을 반복하지 않고 제공 화면의 「연동 시스템 결과만 재조회」를 사용. 실제 효과는 관측 결과로만 판단 |

브라우저에서 오류 뒤 수동 재시도를 확인할 때는 개발자 도구 네트워크 탭에서 새 요청 하나가 발생했는지 봅니다. 이를 실제로 확인하기 전에는 재시도 성공이라고 기록하지 않습니다. AI 연결이나 보안 조치의 시험 요청은 이 문서의 재현 절차에 포함하지 않습니다.
