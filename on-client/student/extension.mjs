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
    renderEvents() { return '학생 구현 대기: 본인 접속·XDR 기록을 연결하세요.'; },
    renderStatus() { return '학생 구현 대기: 기기·세션·알림과 연결 점검 상태를 구분하세요.'; },
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
