// import.meta.env.DEV 전용 검토 패널 — 프로덕션 빌드(dist/)에서 제외된다.
import './reviewPanel.css';

export function mountReviewPanel(workspaceEl, { isLiveApi, devState, callbacks }) {
  workspaceEl.classList.add('has-review-panel');

  const panel = document.createElement('aside');
  panel.className = 'review-panel';
  panel.setAttribute('aria-label', 'DEV 검토 컨트롤 패널');
  panel.innerHTML = `
    <div class="review-header">
      <span class="review-title">DEV 검토 패널</span>
      <span class="sample-pill">${isLiveApi ? '실제 API 연동' : '개발 시뮬레이션'}</span>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">1. 시간대·요일 시나리오</div>
      <div class="ctrl-grid" id="ctrlScenario">
        <button class="ctrl-btn ${devState.scenarioId === 'sat_pm' ? 'active' : ''}" data-scenario="sat_pm">토 오후<br/><small>12.19 16:40</small></button>
        <button class="ctrl-btn ${devState.scenarioId === 'mon_am' ? 'active' : ''}" data-scenario="mon_am">월 오전<br/><small>출근·등교</small></button>
        <button class="ctrl-btn ${devState.scenarioId === 'wed_pm' ? 'active' : ''}" data-scenario="wed_pm">수 오후<br/><small>퇴근 전</small></button>
        <button class="ctrl-btn ${devState.scenarioId === 'fri_night' ? 'active' : ''}" data-scenario="fri_night">금 밤<br/><small>불금</small></button>
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">2. 버튼 구성</div>
      <div class="ctrl-grid" id="ctrlBtnMode">
        <button class="ctrl-btn blue ${devState.buttonMode === 4 ? 'active' : ''}" data-btnmode="4">4버튼 (추천)</button>
        <button class="ctrl-btn blue ${devState.buttonMode === 3 ? 'active' : ''}" data-btnmode="3">3버튼 (초단순)</button>
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">3. 표본 상태 (콜드스타트 폴백)</div>
      <div class="ctrl-grid three" id="ctrlSampleMode">
        <button class="ctrl-btn blue ${devState.sampleMode === 'active' ? 'active' : ''}" data-sample="active">활발</button>
        <button class="ctrl-btn blue ${devState.sampleMode === 'cold' ? 'active' : ''}" data-sample="cold">초기</button>
        <button class="ctrl-btn blue ${devState.sampleMode === 'empty' ? 'active' : ''}" data-sample="empty">0표(null)</button>
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">4. 급상승 스파이크 시뮬레이션</div>
      <div class="ctrl-grid">
        <button class="ctrl-btn danger ${devState.spikeEnabled ? 'active' : ''}" id="btnToggleSpike" style="grid-column: span 2;">
          ${devState.spikeEnabled ? '성남시 급상승 스파이크 ON' : '성남시 급상승 스파이크 OFF'}
        </button>
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">5. IP 추정 지역 (불일치 시트 테스트)</div>
      <select class="ctrl-select" id="ctrlIpRegion">
        <option value="s_eunpyeong">서울 은평구 (기본)</option>
        <option value="seongnam">경기 성남시</option>
        <option value="busan">부산광역시</option>
        <option value="daejeon">대전광역시</option>
        <option value="jeju_city">제주도 제주시</option>
        <option value="">없음 (null)</option>
      </select>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">6. 빠른 화면 이동</div>
      <div class="ctrl-grid three" id="ctrlScreen">
        <button class="ctrl-btn active" data-go="vote">1. 투표</button>
        <button class="ctrl-btn" data-go="result">2. 지도</button>
        <button class="ctrl-btn" data-go="card">3. 카드</button>
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-label">7. 상태 초기화</div>
      <div class="ctrl-grid">
        <button class="ctrl-btn" id="btnResetCooldown">쿨다운 초기화</button>
        <button class="ctrl-btn" id="btnResetAll">전체 초기화</button>
      </div>
    </div>

    <div class="review-note">
      <strong>DEV 검토 포인트</strong><br/>
      • 프로덕션 빌드(<code>npm run build</code>)에서 이 패널과 시뮬레이터는 완전히 제거됩니다.<br/>
      • <b>0표(null)</b> 선택 시 <code>--℃</code>, <code>집계 중</code>, 빈 스파크라인·티커 안전 처리를 바로 확인할 수 있어요.
    </div>
  `;

  workspaceEl.insertBefore(panel, workspaceEl.firstChild);

  const ipSelect = panel.querySelector('#ctrlIpRegion');
  ipSelect.value = devState.ipRegionId || '';

  const setActiveScreen = (target) => {
    panel.querySelectorAll('#ctrlScreen .ctrl-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-go') === target);
    });
  };

  panel.querySelectorAll('#ctrlScenario .ctrl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-scenario');
      panel.querySelectorAll('#ctrlScenario .ctrl-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      callbacks.onScenarioChange(val);
    });
  });

  panel.querySelectorAll('#ctrlBtnMode .ctrl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-btnmode'));
      panel.querySelectorAll('#ctrlBtnMode .ctrl-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      callbacks.onButtonModeChange(val);
    });
  });

  panel.querySelectorAll('#ctrlSampleMode .ctrl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-sample');
      panel.querySelectorAll('#ctrlSampleMode .ctrl-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      callbacks.onSampleModeChange(val);
    });
  });

  const spikeBtn = panel.querySelector('#btnToggleSpike');
  spikeBtn.addEventListener('click', () => {
    const next = callbacks.onToggleSpike();
    spikeBtn.classList.toggle('active', next);
    spikeBtn.textContent = next ? '성남시 급상승 스파이크 ON' : '성남시 급상승 스파이크 OFF';
  });

  ipSelect.addEventListener('change', (e) => {
    callbacks.onIpRegionChange(e.target.value || null);
  });

  panel.querySelectorAll('#ctrlScreen .ctrl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onGoScreen(btn.getAttribute('data-go'));
    });
  });

  panel.querySelector('#btnResetCooldown').addEventListener('click', () => {
    callbacks.onResetCooldown();
  });

  panel.querySelector('#btnResetAll').addEventListener('click', () => {
    callbacks.onResetAll();
  });

  return {
    setActiveScreen,
    syncControls(state) {
      panel.querySelectorAll('#ctrlScenario .ctrl-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-scenario') === state.scenarioId);
      });
      panel.querySelectorAll('#ctrlBtnMode .ctrl-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-btnmode')) === state.buttonMode);
      });
      panel.querySelectorAll('#ctrlSampleMode .ctrl-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-sample') === state.sampleMode);
      });
      spikeBtn.classList.toggle('active', Boolean(state.spikeEnabled));
      spikeBtn.textContent = state.spikeEnabled ? '성남시 급상승 스파이크 ON' : '성남시 급상승 스파이크 OFF';
      ipSelect.value = state.ipRegionId || '';
    },
  };
}
