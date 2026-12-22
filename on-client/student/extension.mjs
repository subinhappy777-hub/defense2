// 이 파일은 학생이 같은 프로젝트에서 이어서 구현합니다.
// 제공 UI를 받은 것만으로 단계 완료를 인정하지 않습니다.
export function createStudentView() {
  return {
    renderIdentity({ me, devices, sessions }) {
      const root = document.createElement('div');
      const deviceStates = {
        compliant: '보안 기준 충족',
        noncompliant: '보안 기준 미충족',
        unknown: '확인 불가',
      };
      const sessionStates = {
        active: '활성',
        expired: '만료',
        revoked: '철회됨',
        unknown: '확인 불가',
      };
      const value = (item) => typeof item === 'string' && item.trim() ? item : '확인 불가';
      const deviceState = (status) => deviceStates[status] ?? deviceStates.unknown;
      const sessionState = (status) => sessionStates[status] ?? sessionStates.unknown;

      function line(parent, text) {
        const p = document.createElement('p');
        p.textContent = text;
        parent.append(p);
      }

      function section(title, resource) {
        const box = document.createElement('section');
        const heading = document.createElement('h3');
        heading.textContent = title;
        box.append(heading);

        if (resource?.mode === 'demo') line(box, '예제 자료');
        else if (resource?.mode === 'disconnected') line(box, '연결 없음');
        else if (resource?.mode === 'unknown') line(box, '확인 불가');

        if (resource?.status === 'loading') line(box, '불러오는 중');
        else if (resource?.status === 'error') {
          line(box, `연결 실패: ${value(resource.error?.message)}`);
        } else if (resource?.status !== 'ok') line(box, '상태 확인 불가');
        root.append(box);
        return box;
      }

      const account = section('현재 계정과 기기·세션', me);
      if (me?.status === 'ok') {
        const data = me.data;
        if (!data?.user || !data?.device || !data?.session) {
          line(account, '사용자·기기·세션 정보를 확인할 수 없습니다.');
        } else {
          line(account, `사용자: ${value(data.user.label)} (ID: ${value(data.user.id)})`);
          line(account, `현재 기기: ${value(data.device.label)} (ID: ${value(data.device.id)}) · ${deviceState(data.device.status)}`);
          line(account, `로그인 세션: ${value(data.session.id)} · ${sessionState(data.session.status)}`);
        }
      }

      const deviceList = section('등록 기기 목록', devices);
      if (devices?.status === 'ok') {
        if (!Array.isArray(devices.data)) line(deviceList, '기기 목록을 확인할 수 없습니다.');
        else if (devices.data.length === 0) line(deviceList, '등록 기기가 없습니다.');
        else {
          const list = document.createElement('ul');
          for (const device of devices.data) {
            const item = document.createElement('li');
            item.textContent = `${value(device?.label)} (ID: ${value(device?.id)}) · ${deviceState(device?.status)}`;
            list.append(item);
          }
          deviceList.append(list);
        }
      }

      const sessionList = section('로그인 세션 목록', sessions);
      if (sessions?.status === 'ok') {
        if (!Array.isArray(sessions.data)) line(sessionList, '세션 목록을 확인할 수 없습니다.');
        else if (sessions.data.length === 0) line(sessionList, '로그인 세션이 없습니다.');
        else {
          const list = document.createElement('ul');
          for (const session of sessions.data) {
            const item = document.createElement('li');
            item.textContent = `세션 ID: ${value(session?.id)} · ${sessionState(session?.status)}`;
            list.append(item);
          }
          sessionList.append(list);
        }
      }
      return root;
    },
    renderDecision({ status, mode, data, error, appId }) {
      const root = document.createElement('div');
      const line = (text) => {
        const p = document.createElement('p');
        p.textContent = text;
        root.append(p);
      };
      const value = (item) => typeof item === 'string' && item.trim() ? item : '확인 불가';

      if (mode === 'demo') line('예제 자료');
      else if (mode === 'disconnected') line('연결 없음');
      else if (mode === 'unknown') line('연결 상태 확인 불가');

      if (status === 'idle') {
        line('앱을 골라 접속을 요청하세요.');
      } else if (status === 'loading') {
        line(`앱 ID: ${value(appId)}`);
        line('판정 확인 중');
      } else if (status === 'error') {
        line(`앱 ID: ${value(appId)}`);
        line(`요청 실패: ${value(error?.message)}`);
        line('요청 실패는 접근 거부 판정이 아닙니다.');
      } else if (status === 'ok') {
        const labels = {
          allow: '접근 허용(allow)',
          deny: '접근 거부(deny)',
          challenge: '추가 확인 필요(challenge)',
          unknown: '판정 확인 불가(unknown)',
        };
        const decision = Object.hasOwn(labels, data?.decision) ? data.decision : 'unknown';
        line(`앱 ID: ${value(data?.appId ?? appId)}`);
        line(`접근 판정: ${labels[decision]}`);
        if (decision === 'challenge') line('이 앱은 추가 인증 절차를 대신 수행하지 않습니다.');
        if (decision === 'unknown') line('접근 허용으로 확인되지 않았습니다.');
        line(`판정 이유: ${value(data?.reason)}`);
        line(`판정 시각: ${value(data?.checkedAt)}`);
      } else {
        line('판정 상태를 확인할 수 없습니다. 접근 허용으로 확인되지 않았습니다.');
      }
      return root;
    },
    renderEvents({ status, mode, data, error }) {
      const root = document.createElement('div');
      const line = (parent, message) => {
        const p = document.createElement('p');
        p.textContent = message;
        parent.append(p);
      };
      const value = (item) => typeof item === 'string' && item.trim() ? item : '확인 불가';
      const labels = {
        access: { allowed: '접근 허용', denied: '접근 거부', unknown: '확인 불가' },
        session: { active: '활성', expired: '만료', revoked: '철회됨', unknown: '확인 불가' },
        device: { compliant: '보안 기준 충족', noncompliant: '보안 기준 미충족', unknown: '확인 불가' },
      };
      const stateText = (group, raw) => {
        const code = Object.hasOwn(labels[group], raw) ? raw : 'unknown';
        return `${labels[group][code]}(${code})`;
      };

      if (mode === 'demo') line(root, '예제 자료');
      else if (mode === 'disconnected') line(root, '연결 없음');
      else if (mode === 'unknown') line(root, '확인 불가');

      if (status === 'loading') {
        line(root, '기록을 불러오는 중');
        return root;
      }
      if (status === 'error') {
        line(root, error?.code === 'CONTRACT_MISMATCH' ? '기록 확인 불가: 응답 형식이 맞지 않습니다.' : '기록을 불러오지 못했습니다.');
        line(root, `오류: ${value(error?.message)}`);
        return root;
      }
      if (status !== 'ok' || !Array.isArray(data)) {
        line(root, '기록을 확인할 수 없습니다.');
        return root;
      }

      const events = [...data].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      if (events.length === 0) {
        line(root, '표시할 기록이 없습니다.');
        return root;
      }

      const filters = document.createElement('div');
      const makeFilter = (title, values, caption) => {
        const label = document.createElement('label');
        label.textContent = title;
        const select = document.createElement('select');
        const all = document.createElement('option');
        all.value = 'all';
        all.textContent = '전체';
        select.append(all);
        for (const raw of values) {
          const option = document.createElement('option');
          option.value = raw;
          option.textContent = caption(raw);
          select.append(option);
        }
        label.append(select);
        filters.append(label);
        return select;
      };
      const kinds = [...new Set(events.map((event) => event.kind))];
      const apps = [...new Set(events.map((event) => event.appId ?? ''))];
      const accesses = [...new Set(events.map((event) => event.state?.access))];
      const kindFilter = makeFilter('기록 종류', kinds, (kind) => kind === 'access' ? '접속(access)' : kind === 'xdr' ? 'XDR 경보(xdr)' : value(kind));
      const appFilter = makeFilter('업무 앱', apps, (appId) => appId || '앱을 확인할 수 없음');
      const accessFilter = makeFilter('접속 상태', accesses, (access) => stateText('access', access));
      root.append(filters);

      const count = document.createElement('p');
      const list = document.createElement('div');
      const detail = document.createElement('div');
      root.append(count, list, detail);

      const showDetail = (event) => {
        detail.replaceChildren();
        const box = document.createElement('section');
        box.setAttribute('data-student-event-detail', event.id);
        const heading = document.createElement('h3');
        heading.textContent = `${event.id} 상세`;
        box.append(heading);
        line(box, `사건 ID: ${value(event.id)}`);
        line(box, `업무 앱: ${event.appId == null ? '앱을 확인할 수 없음' : value(event.appId)}`);
        const addEntries = (title, entries) => {
          const heading = document.createElement('h4');
          heading.textContent = title;
          box.append(heading);
          if (!Array.isArray(entries) || entries.length === 0) {
            line(box, '표시할 항목이 없습니다.');
            return;
          }
          const items = document.createElement('ul');
          for (const entry of entries) {
            const item = document.createElement('li');
            item.textContent = `${value(entry?.id)}: ${value(entry?.text)}`;
            items.append(item);
          }
          box.append(items);
        };
        addEntries('근거', event.evidence);
        addEntries('규칙', event.rules);
        line(box, `접속 상태: ${stateText('access', event.state?.access)}`);
        line(box, `세션 상태: ${stateText('session', event.state?.session)}`);
        line(box, `기기 상태: ${stateText('device', event.state?.device)}`);
        if (Array.isArray(event.supportedActions) && event.supportedActions.length > 0) {
          line(box, '조치 실행 연결은 준비 중입니다.');
          for (const action of event.supportedActions) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = `${action} 미지원`;
            button.disabled = true;
            box.append(button);
          }
        }
        detail.append(box);
      };

      const updateList = () => {
        list.replaceChildren();
        detail.replaceChildren();
        const shown = events.filter((event) =>
          (kindFilter.value === 'all' || event.kind === kindFilter.value)
          && (appFilter.value === 'all' || (event.appId ?? '') === appFilter.value)
          && (accessFilter.value === 'all' || event.state?.access === accessFilter.value));
        count.textContent = `표시된 기록: ${shown.length}건`;
        if (shown.length === 0) {
          line(list, '표시할 기록이 없습니다.');
          return;
        }
        for (const event of shown) {
          const row = document.createElement('section');
          row.setAttribute('data-student-event-id', event.id);
          line(row, `사건 ID: ${value(event.id)}`);
          line(row, `시각: ${value(event.at)}`);
          line(row, `종류: ${event.kind === 'access' ? '접속(access)' : event.kind === 'xdr' ? 'XDR 경보(xdr)' : value(event.kind)}`);
          line(row, `업무 앱: ${event.appId == null ? '앱을 확인할 수 없음' : value(event.appId)}`);
          line(row, `요약: ${value(event.summary)}`);
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = `${event.id} 상세`;
          button.addEventListener('click', () => showDetail(event));
          row.append(button);
          list.append(row);
        }
      };
      kindFilter.addEventListener('change', updateList);
      appFilter.addEventListener('change', updateList);
      accessFilter.addEventListener('change', updateList);
      updateList();
      return root;
    },
    renderStatus({ devices, sessions, notifications, diagnostics, mode }) {
      const root = document.createElement('div');
      const line = (parent, message) => {
        const p = document.createElement('p');
        p.textContent = message;
        parent.append(p);
        return p;
      };
      const value = (item) => typeof item === 'string' && item.trim() ? item : '확인 불가';
      const deviceLabels = {
        compliant: '보안 기준 충족', noncompliant: '보안 기준 미충족', unknown: '확인 불가',
      };
      const sessionLabels = {
        active: '활성', expired: '만료', revoked: '철회됨', unknown: '확인 불가',
      };
      const labelStatus = (labels, raw) => {
        const code = Object.hasOwn(labels, raw) ? raw : 'unknown';
        return `${labels[code]}(${code})`;
      };
      const heading = (title) => {
        const section = document.createElement('section');
        const h = document.createElement('h3');
        h.textContent = title;
        section.append(h);
        root.append(section);
        return section;
      };
      const retry = (section, resource) => {
        const code = resource?.error?.code;
        const timeout = typeof code === 'string' && code.includes('TIMEOUT');
        if (timeout) line(section, '시간 초과로 확인하지 못했습니다.');
        line(section, `오류: ${value(resource?.error?.message)}`);
        line(section, '다시 시도는 위쪽 다시 불러오기 버튼을 직접 누르세요.');
      };

      if (mode === 'demo') line(root, '예제 자료');
      else if (mode === 'disconnected') line(root, '연결 없음');
      else if (mode === 'unknown') line(root, '연결 상태 확인 불가');

      const deviceSection = heading('등록 기기');
      if (devices?.status === 'loading') line(deviceSection, '등록 기기를 불러오는 중');
      else if (devices?.status === 'error') {
        line(deviceSection, '등록 기기를 불러오지 못했습니다.');
        retry(deviceSection, devices);
      } else if (devices?.status === 'ok' && Array.isArray(devices.data)) {
        if (devices.data.length === 0) line(deviceSection, '등록된 기기가 없습니다.');
        else {
          const list = document.createElement('ul');
          for (const device of devices.data) {
            const item = document.createElement('li');
            item.textContent = `${value(device?.label)} (ID: ${value(device?.id)}) · ${labelStatus(deviceLabels, device?.status)}`;
            list.append(item);
          }
          deviceSection.append(list);
        }
      } else line(deviceSection, '등록 기기 상태를 확인할 수 없습니다.');

      const sessionSection = heading('현재 세션');
      line(sessionSection, '지금 검증된 연결 한 개만 조회합니다. 과거 세션 목록이 아닙니다.');
      if (sessions?.status === 'loading') line(sessionSection, '현재 세션을 불러오는 중');
      else if (sessions?.status === 'error') {
        line(sessionSection, '현재 세션을 불러오지 못했습니다.');
        retry(sessionSection, sessions);
      } else if (sessions?.status === 'ok' && Array.isArray(sessions.data)) {
        if (sessions.data.length === 0) line(sessionSection, '현재 연결 없음');
        else {
          const list = document.createElement('ul');
          for (const session of sessions.data) {
            const item = document.createElement('li');
            item.textContent = `세션 ID: ${value(session?.id)} · ${labelStatus(sessionLabels, session?.status)}`;
            list.append(item);
          }
          sessionSection.append(list);
        }
      } else line(sessionSection, '현재 세션 상태를 확인할 수 없습니다.');

      const notificationSection = heading('알림');
      if (!Array.isArray(notifications)) line(notificationSection, '알림을 확인할 수 없습니다.');
      else if (notifications.length === 0) line(notificationSection, '주의할 알림이 없습니다.');
      else {
        const list = document.createElement('ul');
        for (const notice of notifications) {
          const item = document.createElement('li');
          item.textContent = `자료: ${value(notice?.resource)} · 코드: ${value(notice?.code)} · 내용: ${value(notice?.message)}`;
          const informationalCodes = new Set(['compliant', 'noncompliant', 'unknown', 'active', 'expired', 'revoked', 'access', 'xdr', 'allowed', 'denied']);
          if (!informationalCodes.has(notice?.code)) {
            line(item, '다시 시도는 위쪽 다시 불러오기 버튼을 직접 누르세요.');
          }
          list.append(item);
        }
        notificationSection.append(list);
      }

      const diagnosticSection = heading('도움정보');
      let copyText = null;
      if (diagnostics?.status === 'loading') line(diagnosticSection, '도움정보를 불러오는 중');
      else if (diagnostics?.status === 'error') {
        line(diagnosticSection, '도움정보를 불러오지 못했습니다.');
        retry(diagnosticSection, diagnostics);
      } else if (diagnostics?.status === 'ok' && diagnostics.data && typeof diagnostics.data === 'object') {
        const data = diagnostics.data;
        const safe = {
          requestId: value(data.requestId),
          component: value(data.component),
          version: value(data.version),
          checkedAt: value(data.checkedAt),
          engine: { mode: value(data.engine?.mode), code: value(data.engine?.code) },
        };
        line(diagnosticSection, `요청 ID: ${safe.requestId}`);
        line(diagnosticSection, `구성 요소: ${safe.component}`);
        line(diagnosticSection, `버전: ${safe.version}`);
        line(diagnosticSection, `확인 시각: ${safe.checkedAt}`);
        line(diagnosticSection, `엔진 모드: ${safe.engine.mode}`);
        line(diagnosticSection, `엔진 코드: ${safe.engine.code}`);
        copyText = JSON.stringify(safe, null, 2);
      } else if (diagnostics?.status === 'idle') {
        line(diagnosticSection, '도움정보를 불러오려면 위쪽 도움정보 불러오기 버튼을 누르세요.');
      } else line(diagnosticSection, '도움정보를 확인할 수 없습니다.');
      line(diagnosticSection, '도움 요청에 쓸 정보입니다. 복사 버튼을 누를 때만 클립보드에 복사합니다.');
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.textContent = '도움정보 복사';
      copyButton.disabled = copyText === null;
      const copyResult = line(diagnosticSection, '');
      copyButton.addEventListener('click', async () => {
        if (copyText === null) return;
        try {
          await navigator.clipboard.writeText(copyText);
          copyResult.textContent = '도움정보를 복사했습니다.';
        } catch {
          copyResult.textContent = '도움정보를 복사하지 못했습니다. 클립보드 권한을 확인하세요.';
        }
      });
      diagnosticSection.append(copyButton);
      return root;
    },
    renderVulnerabilities({ status, mode, data, error }) {
      const root = document.createElement('section');
      const line = (parent, text) => {
        const p = document.createElement('p');
        p.textContent = text;
        parent.append(p);
      };
      const hasValue = (value) => value !== undefined && value !== null && value !== '';
      const field = (parent, label, value) => {
        if (hasValue(value)) line(parent, `${label}: ${value}`);
      };
      if (mode === 'demo') line(root, '예제 자료입니다.');
      else if (mode === 'disconnected') line(root, '연결 없음');
      else if (mode === 'unknown') line(root, '연결 상태 확인 불가');

      if (status === 'idle') {
        line(root, '조회 전(idle). 위쪽 설치 패키지 조회 버튼을 눌러 확인하세요.');
        return root;
      }
      if (status === 'loading') {
        line(root, '설치 패키지와 OSV 정보 조회 중(loading). 이전 표는 현재 결과가 아닙니다.');
        return root;
      }
      if (status === 'error') {
        line(root, `조회 실패(error): ${typeof error?.message === 'string' ? error.message : '원인을 확인할 수 없습니다.'}`);
        field(root, '오류 코드', error?.code);
        line(root, '취약점 없음으로 판단할 수 없습니다. 필요하면 위쪽 설치 패키지 조회 버튼을 직접 다시 누르세요.');
        return root;
      }
      if (status !== 'ok' || !data || typeof data !== 'object') {
        line(root, '조회 상태를 확인할 수 없습니다.');
        return root;
      }

      const scanStates = {
        complete: '모두 조회',
        partial: '일부 조회 실패',
        not_checked: '아직 조회 안 함',
        not_configured: '조회 대상 프로젝트 설정 필요',
        unverifiable: 'lock 파일 확인 불가',
      };
      const packageStates = {
        known_vulnerabilities: '알려진 항목 있음',
        none_found: '조회 범위에서 알려진 항목 없음',
        unverifiable: '조회 확인 불가',
      };
      line(root, `전체 조회 상태: ${scanStates[data.status] ?? '확인 불가'}(${data.status ?? 'unknown'})`);
      if (data.status === 'not_checked') line(root, '승인된 공개 패키지 조회 대상이 없어 아직 조회하지 않았습니다.');
      if (data.status === 'not_configured') line(root, '조회 대상 프로젝트 설정이 필요합니다.');
      if (data.status === 'partial' || data.status === 'unverifiable') {
        line(root, '일부 실패나 확인 불가는 취약점 없음이라는 뜻이 아닙니다. 확인된 항목만 아래에 표시합니다.');
      }
      field(root, '잠금 파일 버전', data.lockfileVersion);
      field(root, '잠금 파일 해시', data.lockfileHash);
      field(root, '전체 확인 시각', data.checkedAt);

      if (!Array.isArray(data.packages) || data.packages.length === 0) {
        line(root, '표시할 패키지 조회 결과가 없습니다. 미조회·실패를 안전으로 판단하지 마세요.');
        return root;
      }
      const list = document.createElement('ul');
      for (const pkg of data.packages) {
        const item = document.createElement('li');
        if (hasValue(pkg?.name)) item.dataset.studentPackageName = String(pkg.name);
        if (hasValue(pkg?.version)) item.dataset.studentPackageVersion = String(pkg.version);
        field(item, '패키지', pkg?.name);
        field(item, '설치된 정확한 버전', pkg?.version);
        line(item, `조회 상태: ${packageStates[pkg?.status] ?? '확인 불가'}(${pkg?.status ?? 'unknown'})`);
        field(item, '조회 출처', pkg?.source);
        field(item, '패키지 확인 시각', pkg?.checkedAt);
        const findings = Array.isArray(pkg?.vulnerabilities) ? pkg.vulnerabilities : [];
        if (pkg?.status === 'unverifiable' && findings.length > 0) {
          line(item, '일부 확인·전체 조회 확인 불가. 확인된 취약점 ID는 유지합니다.');
        }
        for (const finding of findings) {
          field(item, '취약점 ID', finding?.id);
          field(item, '취약점 수정 시각', finding?.modified);
        }
        if (pkg?.status === 'none_found') {
          line(item, '조회 시점과 범위에서 알려진 항목이 없다는 뜻이며, 패키지나 앱 전체의 안전을 보장하지 않습니다.');
        }
        list.append(item);
      }
      root.append(list);
      return root;
    },
    renderAiConnection({ status, mode, data, error, checkedAt, explanationAccepted }) {
      const root = document.createElement('div');
      const line = (message) => {
        const p = document.createElement('p');
        p.textContent = message;
        root.append(p);
      };
      const errorGuidance = {
        ON_AI_LOGIN_REQUIRED: '학생 앱에서 먼저 포털 계정을 연결하세요.',
        ON_AI_PROVISIONING_PENDING: '앱 권한 준비 중입니다. 담당자에게 계정 연결과 앱 권한을 확인하세요.',
        ON_AI_AUTHORIZATION_CHANGED: '앱 권한이 변경됐습니다. 담당자에게 현재 권한을 확인하세요.',
        AI_REQUEST_UNVERIFIED: 'AI 연결을 확인할 수 없습니다. 담당자에게 계정 연결과 앱 권한을 확인하세요.',
        WB_CLCO_AUTH_REQUIRED: '인증 실패입니다. 계정 연결을 다시 확인하고 담당자에게 문의하세요.',
        WB_CLCO_ACCESS_BLOCKED: '접근이 제한됐습니다. 담당자에게 앱 이용 권한을 확인하세요.',
        WB_CLCO_COHORT_BUDGET_EXHAUSTED: '반 사용량이 소진됐습니다. 담당자에게 확인하세요.',
        WB_CLCO_LIMIT_REACHED: 'AI 이용 한도에 도달했습니다. 담당자에게 확인하세요.',
        WB_CLCO_SESSION_CLOSED: '현재 이용 시간이 아닙니다. 이용 시간을 확인하세요.',
        WB_CLCO_RATE_LIMITED: '요청이 제한됐습니다. 잠시 뒤 직접 다시 점검하세요.',
        WB_CLCO_TIMEOUT: '점검 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.',
        REQUEST_TIMEOUT: '점검 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.',
        ENGINE_TIMEOUT: '점검 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.',
        TIMEOUT: '점검 시간이 초과됐습니다. 잠시 뒤 직접 다시 점검하세요.',
        NETWORK_ERROR: '네트워크 오류입니다. 연결을 확인한 뒤 직접 다시 점검하세요.',
        CANCELLED: '점검이 취소됐습니다. 이전 결과는 현재 결과가 아닙니다.',
        WB_CLCO_CANCELLED: '점검이 취소됐습니다. 이전 결과는 현재 결과가 아닙니다.',
        REQUEST_CANCELLED: '점검이 취소됐습니다. 이전 결과는 현재 결과가 아닙니다.',
        MODEL_NOT_CONFIGURED: '사용할 AI 모델이 설정되지 않았습니다. 담당자에게 모델 허용 설정을 확인하세요.',
        ON_AI_MODEL_LIST_EMPTY: '사용할 수 있는 AI 모델이 없습니다. 담당자에게 모델 허용 설정을 확인하세요.',
      };
      if (mode === 'demo') line('예제 자료입니다. 실제 AI 연결 결과가 아닙니다.');
      else if (mode === 'disconnected') line('연결 없음');
      else if (mode === 'unknown') line('연결 상태 확인 불가');
      if (status === 'idle') line('AI 연결 점검 전입니다. 이전 점검 결과는 현재 결과가 아닙니다.');
      else if (status === 'loading') line('AI 연결 점검 중입니다.');
      else if (status === 'ok') {
        if (data?.transportChecked !== true || !['test', 'verified'].includes(data?.audienceAuthorization)) {
          line('AI 연결 점검 결과를 확인할 수 없습니다.');
        } else {
          line(data.audienceAuthorization === 'test' ? '시험 연결 점검(test)' : '앱 권한 확인 후 점검(verified)');
          line(`응답 모델 수: ${Number.isInteger(data.modelCount) ? data.modelCount : '확인 불가'}`);
          line(`점검 시각: ${typeof checkedAt === 'string' && checkedAt ? checkedAt : '확인 불가'}`);
          line('모델 목록 응답만 확인했습니다. 사건 설명은 보안 기록에서 따로 요청해야 합니다.');
          if (explanationAccepted !== true) line('사건 설명은 아직 실행하지 않았습니다.');
        }
      } else if (status === 'error') {
        const code = typeof error?.code === 'string' && Object.hasOwn(errorGuidance, error.code) ? error.code : 'AI_REQUEST_UNVERIFIED';
        line(`AI 연결 점검 실패 · 코드: ${code} · 내용: ${typeof error?.message === 'string' && error.message ? error.message : '확인 불가'}`);
        line(errorGuidance[code]);
      } else line('AI 연결 점검 상태를 확인할 수 없습니다.');
      line('다시 점검하려면 위쪽 AI 연결 점검 버튼을 직접 누르세요. 자동으로 다시 요청하지 않습니다.');
      return root;
    },
    renderExplanation({ event, explanation, checkedAt }) {
      const root = document.createElement('div');
      const line = (message) => {
        const p = document.createElement('p');
        p.textContent = message;
        root.append(p);
      };
      const list = (heading, entries) => {
        line(heading);
        if (entries.length === 0) {
          line('없음');
          return;
        }
        const ul = document.createElement('ul');
        for (const text of entries) {
          const li = document.createElement('li');
          li.textContent = text;
          ul.append(li);
        }
        root.append(ul);
      };
      if (explanation?.status === 'error') {
        const code = typeof explanation.error?.code === 'string' ? explanation.error.code : 'AI_REQUEST_UNVERIFIED';
        const message = typeof explanation.error?.message === 'string' ? explanation.error.message : '확인 불가';
        line(`AI 설명 실패 · 코드: ${code} · 내용: ${message}`);
        line('설명 요청이 실패했습니다. 근거 부족이나 연결 문제를 확인하세요. 보안 기록은 그대로입니다.');
        return root;
      }
      if (typeof event?.id !== 'string' || !event.id) {
        line('보안 기록에서 기록을 먼저 고르세요.');
        return root;
      }
      if (explanation?.status === 'loading') {
        line(`사건 ${event.id}의 AI 설명 요청 중입니다.`);
        return root;
      }
      if (explanation?.status !== 'ok') {
        line('AI 사건 설명을 아직 요청하지 않았습니다.');
        return root;
      }
      const data = explanation.data;
      const evidence = Array.isArray(event.evidence) ? event.evidence : [];
      const rules = Array.isArray(event.rules) ? event.rules : [];
      const supportedActions = Array.isArray(event.supportedActions) ? event.supportedActions : [];
      const refs = data?.evidenceIds;
      const proposals = data?.proposals;
      const evidenceById = new Map(evidence.map((item) => [item.id, item.text]));
      const refsMatch = Array.isArray(refs) && refs.length === evidenceById.size
        && new Set(refs).size === refs.length && refs.every((id) => evidenceById.has(id));
      const proposalsMatch = Array.isArray(proposals) && proposals.every((proposal) =>
        typeof proposal?.action === 'string' && supportedActions.includes(proposal.action)
        && typeof proposal.reason === 'string' && Array.isArray(proposal.evidenceIds)
        && proposal.evidenceIds.length > 0 && proposal.evidenceIds.every((id) => evidenceById.has(id)));
      if (typeof data?.summary !== 'string' || !refsMatch || !proposalsMatch
        || data.requiresHumanConfirmation !== true || data.executed !== false) {
        line('AI 설명을 사용할 수 없습니다. 근거가 현재 기록과 맞지 않거나 미실행 상태를 확인할 수 없습니다.');
        const code = typeof explanation.error?.code === 'string' ? explanation.error.code : 'ON_AI_INVALID_OUTPUT';
        line(`확인 코드: ${code}`);
        line('보안 기록은 그대로입니다.');
        return root;
      }
      root.dataset.studentExplanationEvent = event.id;
      line('AI 설명(참고용)');
      line(`사건 ID: ${event.id}`);
      line(`AI 요약: ${data.summary}`);
      if (typeof checkedAt === 'string' && checkedAt) line(`설명 확인 시각: ${checkedAt}`);
      line('사실 판단은 인용한 근거와 연동 시스템이 알려 준 상태를 기준으로 하세요.');
      list('인용한 근거', refs.map((id) => `${id} — ${evidenceById.get(id)}`));
      list('현재 규칙', rules.map((rule) => `${rule.id} — ${rule.text}`));
      const stateNames = { access: '접속', session: '세션', device: '기기' };
      const unknownStates = Object.entries(stateNames)
        .filter(([key]) => event.state?.[key] === 'unknown')
        .map(([, label]) => `${label}: 확인 불가(unknown)`);
      list('확인되지 않은 현재 상태', unknownStates);
      line('조치 제안');
      if (proposals.length === 0) {
        line(supportedActions.length === 0
          ? '연동 시스템이 지원하는 조치가 없어 제안이 없습니다(정상).'
          : 'AI가 이 기록에 맞는 조치를 제안하지 않았습니다.');
      } else {
        list('제안 내용', proposals.map((proposal) =>
          `${proposal.action} — ${proposal.reason} (근거 ${proposal.evidenceIds.join(', ')}) · 사람 확인이 필요하며 실행되지 않았습니다.`));
      }
      line('AI 설명과 제안은 참고 정보이며 보안 조치는 실행되지 않았습니다.');
      return root;
    },
    renderAction({ status, event, actionId, target, receipt, observation, message, confirmationExpiresAt, error }) {
      const root = document.createElement('div');
      const line = (value) => {
        const p = document.createElement('p');
        p.textContent = value;
        root.append(p);
      };
      const present = (value) => (typeof value === 'string' && value.length > 0)
        || (typeof value === 'number' && Number.isFinite(value));
      const show = (label, value) => { if (present(value)) line(`${label}: ${value}`); };

      if (status === 'idle') {
        line('아직 미실행(idle). AI 제안만으로 조치가 실행되지는 않습니다.');
        line('조치 버튼과 사람 확인은 제공 화면에서 처리합니다.');
        return root;
      }

      const validEvent = present(event?.id);
      const validAction = present(actionId);
      const receiptMatches = receipt == null || (
        validEvent && validAction && receipt.eventId === event.id && receipt.actionId === actionId
        && present(receipt.requestId)
      );
      if (!receiptMatches || (status === 'succeeded' && receipt?.superseded === true)) {
        line('결과 불명(unknown): 영수증이 현재 사건·조치와 맞지 않거나 최신 결과가 아닙니다.');
        line('제공 화면에서 연동 시스템 결과만 다시 조회하세요. 조치를 다시 전송하지 마세요.');
        return root;
      }

      const effectConfirmed = status === 'succeeded' && observation?.effectApplied === true;
      const labels = {
        loading: '조치 준비 또는 연동 시스템 결과 조회 중(loading). 아직 결과가 없습니다.',
        prepared: '준비됨·미실행(prepared). 대상과 조치를 사람이 확인해야 하며 아직 전달되지 않았습니다.',
        executing: '서버에 전달 중(executing). 처리 결과는 아직 확인되지 않았습니다.',
        pending: '서버 접수·처리 중(pending). 접수 응답(ACK)은 효과 확인이 아닙니다.',
        denied: '연동 시스템이 거절했습니다(denied). 효과가 확인되지 않았습니다.',
        failed: '연동 시스템의 조치가 실패했습니다(failed). 효과가 확인되지 않았습니다.',
        unknown: '결과 불명(unknown). 성공이나 효과 없음으로 판단하지 마세요.',
        expired: '확인 기한 지남(expired). 제공 화면에서 조치를 다시 준비하세요.',
        error: '요청이 처리되지 않았습니다(error). 거절이나 효과 확인 결과가 아닙니다.',
      };
      if (status === 'succeeded') line(effectConfirmed
        ? '효과 확인(succeeded). 연동 시스템의 실제 효과가 관측됐습니다.'
        : '결과 불명(unknown). 효과 확인에 필요한 관측·대상·영수증이 부족합니다.');
      else line(labels[status] ?? '조치 상태 확인 불가. 제공 화면에서 결과를 다시 조회하세요.');

      show('사건 ID', event?.id);
      if (Array.isArray(event?.evidence)) {
        for (const item of event.evidence) show('근거 ID', item?.id);
      }
      show('조치 ID', actionId);
      show('대상 ID', target?.id);
      show('대상 세대', target?.generation);
      if (status === 'prepared' || status === 'expired') show('사람 확인 기한', confirmationExpiresAt);
      show('요청 ID', receipt?.requestId);
      show('영수증 ID', receipt?.receiptId);
      show('영수증 버전', receipt?.version);
      if (receipt?.replayed === true) line('기존 요청의 영수증을 다시 받았습니다(replayed). 새 집행으로 세지 않습니다.');
      if (receipt?.superseded === true) line('이전 조회 결과입니다(superseded). 최신 결과를 다시 확인하세요.');
      if (effectConfirmed) {
        show('관측 시각', observation.observedAt);
        line('effectApplied: true');
      } else if (status === 'unknown' || status === 'succeeded' || receipt?.superseded === true) {
        line('제공 화면의 ‘연동 시스템 결과만 재조회’를 사용하세요. 재집행하지 마세요.');
      }
      if (['denied', 'failed'].includes(status)) show('처리 메시지', message);
      if (status === 'error' || status === 'expired') {
        show('오류 코드', error?.code);
        show('오류 내용', error?.message);
      }

      if (validEvent && validAction && receiptMatches && status !== 'error'
        && status !== 'unknown' && status !== 'expired'
        && (status !== 'succeeded' || effectConfirmed)) {
        root.dataset.studentActionEvent = String(event.id);
        if (present(receipt?.requestId)) root.dataset.studentActionRequest = String(receipt.requestId);
      }
      return root;
    },
  };
}

