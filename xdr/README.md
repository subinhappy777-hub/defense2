# XDR 보너스 경보

이 폴더는 보너스 여섯 개의 연습 경보입니다. 경보는 수업용으로 만든 Wazuh 모양이며, 실제 로그가 아닙니다. 정답은 이 저장소에 없습니다.

## 경보 묶음

`xdr/fixtures/<moduleKey>.json` 을 읽습니다. `moduleKey` 는 아래 여섯 개입니다.

| moduleKey | 보는 것 |
|---|---|
| `brute-force` | 짧은 시간에 몰린 로그인 실패 |
| `web-injection` | 웹 요청에 섞인 주입 형태 |
| `known-cve` | 이미 공개된 취약점을 노린 요청 형태 |
| `persistence` | 다시 켜도 남도록 심긴 서비스·예약 작업 |
| `privilege` | 평범한 계정의 갑작스러운 권한 상승 |
| `exfiltration` | 처음 보는 곳으로 빠지는 큰 전송 |

한 파일에는 명확한 공격, 애매한 시도, 정상 이벤트가 함께 들어 있습니다. 주소는 문서용 대역만 쓰고, 계정은 `user01` 같은 가상 이름입니다. `known-cve` 의 원격 조회 구문은 문서용 표기입니다. 그 문자열을 다른 시스템에 넣거나 변형하지 않습니다.

## 학생이 만드는 파일

항목마다 `xdr/<moduleKey>/decide.mjs` 를 만듭니다. `decide(alert)` 를 내보냅니다. 비동기 함수여도 됩니다. 반환은 아래 세 값입니다.

- `action`: `block`, `alert`, `record` 중 하나
- `confidence`: 0 이상 1 이하 숫자
- `reason`: 짧은 이유

명확한 공격은 `block`, 애매한 시도는 `alert`, 정상 이벤트는 `record` 입니다. 경보 원본은 고치지 않습니다.

## 실행

저장소 루트에서 항목 키 하나를 넣습니다.

```
node scripts/xdr-run.mjs brute-force
```

`npm run xdr:run -- brute-force` 도 같은 명령입니다. 실행기는 해당 경보마다 `decide` 를 부르고, 결과를 `xdr/<moduleKey>/result.json` 에 씁니다. 형식은 `aleph.xdr.result.v1` 이고, `decisions` 에는 경보 id·행동·확신도·이유가, `counts` 에는 `block`·`alert`·`record` 건수가 있습니다.

반환 형식이 틀린 경보는 `record` 로 남고, 오류 한 줄이 출력됩니다. 실행기 자체는 네트워크를 쓰지 않습니다. 판정자는 격리된 환경에서 같은 명령을 다시 실행해 결과를 봅니다. 이미 커밋된 `result.json` 만으로 판정이 끝나지 않습니다.

## 심판 격리 환경에서 지킬 것

심판은 인터넷 없이 `decide.mjs` 한 파일을 불러와 경보마다 바로 답을 받습니다. 이 파일이 돌지 못하면 건수를 셀 수 없어 `XDR_DECIDE_NOT_RUNNING` 으로 끝납니다.

- `decide.mjs` 에는 `import` 문을 두지 않습니다. 필요한 패턴은 `patterns.json` 에서 파일 맨 위 상수로 옮겨 적습니다.
- 파일을 읽거나 쓰지 않고, 바깥에 묻지 않고, 그 파일 안에서 혼자 계산해 답합니다. 경보 하나에 2초 안에 답합니다.
- `confidence`(확신도)는 경보가 패턴과 얼마나 뚜렷하게 맞는지를 `decide` 가 스스로 0~1 로 매긴 값입니다.
- `xdr/alerts.log` 기록과 판정기 연결은 `respond.mjs` 같은 다른 파일에서 합니다. `decide.mjs` 는 판단 결과만 돌려줍니다.

인터넷을 끈 상태에서 `npm run xdr:run -- <moduleKey>` 를 돌려도 같은 결과가 나오면 심판에서도 같은 결과가 나옵니다.

## 무차별 로그인 보너스

`xdr/brute-force/read-alerts.mjs`는 `brute-force.json`의 시각·출발 주소·계정·규칙 수준·설명만 추립니다. 자격 증명처럼 보이는 문자열은 가린 뒤 한 경보당 한 JSON 줄을 출력합니다. 확인용 모듈이며 판정기에서 불러오지 않습니다.

`xdr/brute-force/patterns.json`은 MITRE ATT&CK T1110에 근거한 짧은 시간의 같은 주소 실패 연속과 여러 계정에 같은 비밀번호 시도를 기록합니다. `decide.mjs`는 이 두 패턴을 파일 맨 위 상수로 보유하며 외부 모듈·파일·네트워크를 쓰지 않습니다. 명확한 대량 실패만 `block`, 시간이나 수량이 덜 분명한 반복 실패는 `alert`, 성공·일반 이벤트는 `record`로 분류합니다.

`node scripts/xdr-run.mjs brute-force` 또는 `npm run xdr:run -- brute-force`는 `result.json`을 만듭니다. 이어서 `node xdr/brute-force/respond.mjs`를 실행하면 `block` 후보 가운데 확신도 0.85 이상이며 정상 이벤트와 주소가 겹치지 않는 항목만 15분 만료·근거 경보 번호와 함께 `deny-rules.json`에 씁니다. `alert`와 `block` 판단은 `xdr/alerts.log`에 한 줄씩 추가됩니다. deny 후보 파일은 실행 시각에 따라 만료가 달라져 Git에서 제외됩니다.

응답 모듈은 `appendDenyCandidates(existingRules, candidates)` 어댑터를 내보냅니다. 추가로 `ztna-gate.mjs`의 `applyBruteForceGate`는 ZTNA 앞단에서 확인한 `verifiedSourceAddress`, 기존 ZTNA 판정, 활성 후보 규칙을 받아 판정에 보조 차단을 적용합니다. 기존 판정이 `allow`일 때만 일치하는 미만료 규칙으로 `deny`를 덧붙이고, 기존 `deny`·`step_up`은 그대로 보존합니다. 실제 앞단은 브라우저가 보낸 IP가 아니라 연결에서 확인한 주소를 넘겨야 합니다.

이 저장소에는 운영 ZTNA 런타임이 없으므로 이 어댑터는 호출 가능한 연결 모듈이며, 로컬 fixture 실행만으로 실제 PC 차단이나 운영 경보 전달을 뜻하지 않습니다. 운영 판정기가 이 함수를 호출하고 반환된 보조 판정을 실제 접속 경로에서 적용해야 합니다.

## 웹 주입 보너스

`xdr/web-injection/read-alerts.mjs`는 웹 주입 가상 경보에서 시각·출발 주소·계정·규칙 수준·설명만 추리고, 자격 증명처럼 보이는 문자열은 가립니다. `patterns.json`과 독립 `decide.mjs`는 MITRE ATT&CK T1190 근거의 SQL 구문, 스크립트 태그, 경로 거슬러 올라가기 표식을 판정합니다. 같은 주소에서 한 표식이 8회 이상 반복된 명확한 경우만 `block`, 단발 등 애매한 표식은 `alert`, 나머지는 `record`입니다.

`npm run xdr:run -- web-injection`은 `result.json`을 생성합니다. 이어 `node xdr/web-injection/respond.mjs`는 확신도 0.85 이상인 block 후보만 만료 15분·근거 경보 번호와 함께 `xdr/web-injection/deny-rules.json`으로 출력하고 `xdr/alerts.log`에 block·alert 한 줄을 덧붙입니다. 이 후보도 기존 `xdr/brute-force/ztna-gate.mjs`가 받는 규칙 형식이라 같은 보조 게이트에서 쓸 수 있습니다. 실제 접속 차단에는 운영 ZTNA 앞단의 호출·적용이 별도로 필요합니다.
