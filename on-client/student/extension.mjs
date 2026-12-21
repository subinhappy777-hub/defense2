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
    renderStatus() { return '학생 구현 대기: 기기·세션·알림과 연결 점검 상태를 구분하세요.'; },
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
