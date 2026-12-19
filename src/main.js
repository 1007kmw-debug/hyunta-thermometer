import './styles/tokens.css';
import './styles/layout.css';
import './styles/map.css';
import './styles/sheets.css';

import { getAutoScenarioId, getReasonLabel } from './data/copyByTime.js';
import { formatRegionDisplay, getRegionById } from './data/regions.js';
import {
  applyOptimisticVote,
  buildShareSummaryText,
  buildViewModel,
  createEmptyApiState,
  ERROR_MESSAGES,
  fetchState,
  isLiveApiEnabled,
  mergeVoteSummary,
  submitReason,
  submitVote,
} from './lib/api.js';
import {
  clearUserState,
  getAnonToken,
  isWithinReplaceWindow,
  loadUserState,
  MAX_REGION_CHANGES,
  saveUserState,
} from './lib/storage.js';
import { renderHeroResult, renderVotePanel } from './components/VotePanel.js';
import {
  openCityDetailSheet,
  renderKoreaMap,
  resetTickerIndex,
  startTickerLoop,
} from './components/KoreaMap.js';
import {
  bindRegionSearch,
  clearRegionSearch,
  openMismatchSheet,
  renderRegionCard,
  resolveGpsRegion,
} from './components/RegionSheet.js';
import { copyTextSafe, createCaptureModal } from './components/CaptureModal.js';
import { createServiceInfoModal } from './components/ServiceInfoModal.js';

const POLL_INTERVAL_MS = 20000;

function renderAppShell(root) {
  root.innerHTML = `
  <div class="workspace" id="workspace">
    <main class="phone-stage">
      <div class="phone-frame" id="phoneFrame">
        <!-- 앱인토스 기본 상단 바 -->
        <header class="ait-topbar">
          <div class="ait-topbar-left">
            <button class="ait-icon-btn" id="btnTopBack" aria-label="뒤로가기">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
          </div>
          <div class="ait-title">지금 현타 온도계</div>
          <div class="ait-topbar-right">
            <button class="ait-icon-btn" id="btnTopInfo" aria-label="서비스 안내" title="서비스 안내">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.7" fill="currentColor"/></svg>
            </button>
            <button class="ait-icon-btn" id="btnTopClose" aria-label="닫기">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </header>

        <!-- 스크롤 가능한 본문 -->
        <div class="app-scroll" id="appScroll">
          <!-- 화면 1: 초단순 1탭 투표 -->
          <section class="screen vote-screen active" id="screenVote">
            <div>
              <div class="live-badge-row">
                <div class="live-badge">
                  <span class="pulse-dot"></span>
                  <span id="voteLiveCount">최근 3시간 집계 시작 대기 중</span>
                </div>
                <span class="date-tag" id="voteDateTag">[--.-- - --:--]</span>
              </div>
              <h1 class="vote-headline" id="voteHeadline">지금 이 순간,\n당신의 기분 온도는?</h1>
              <p class="vote-sub">로그인·권한 없이 딱 한 번 누르면 전국·우리 시 온도가 바로 떠요</p>

              <!-- 미니 반응형 온도계 -->
              <div class="mini-thermo-card">
                <svg width="26" height="44" viewBox="0 0 26 44" aria-hidden="true">
                  <rect x="8" y="3" width="10" height="28" rx="5" fill="#EDF0F4"/>
                  <rect id="miniThermoStem" x="10.5" y="14" width="5" height="18" rx="2.5" fill="#8B95A1"/>
                  <circle cx="13" cy="34" r="9" fill="#EDF0F4"/>
                  <circle id="miniThermoBulb" cx="13" cy="34" r="6.2" fill="#8B95A1"/>
                </svg>
                <div class="thermo-track-wrap">
                  <div class="thermo-meta">
                    <span id="miniThermoLabel">버튼에 손을 올리면 온도가 반응해요</span>
                    <span class="thermo-temp-readout" id="miniThermoValue">--℃</span>
                  </div>
                  <div class="thermo-track">
                    <div class="thermo-fill" id="miniThermoFill"></div>
                  </div>
                </div>
              </div>
            </div>

            <div id="voteButtonsContainer" class="vote-buttons-4"></div>

            <div class="vote-footer">
              <span class="sim-disclaimer" id="voteDisclaimer">실시간 익명 집계 · 원본 IP·GPS 미저장</span>
              <button class="link-subtle" id="btnOpenInfo">서비스 안내 · 베이지안 보정 기준</button>
            </div>
          </section>

          <!-- 화면 2: 결과 + 데이터 신뢰도 + 지도 -->
          <section class="screen result-screen" id="screenResult">
            <!-- 히어로 온도 게이지 카드 -->
            <div class="card">
              <div class="hero-top-row">
                <span class="sim-mini-badge" id="heroDataBadge">최근 3시간 실시간 집계</span>
                <span class="status-badge" id="resultStatusBadge">⏳ 집계 중</span>
              </div>

              <div class="gauge-wrap">
                <svg class="gauge-svg" viewBox="0 0 240 138" aria-label="전국 온도 게이지">
                  <defs>
                    <linearGradient id="tempArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stop-color="#3182F6"/>
                      <stop offset="28%" stop-color="#22B8CF"/>
                      <stop offset="55%" stop-color="#FFB020"/>
                      <stop offset="78%" stop-color="#FF7043"/>
                      <stop offset="100%" stop-color="#F04452"/>
                    </linearGradient>
                  </defs>
                  <path d="M 24 120 A 96 96 0 0 1 216 120" fill="none" stroke="#EDF0F4" stroke-width="18" stroke-linecap="round"/>
                  <path id="gaugeActiveArc" d="M 24 120 A 96 96 0 0 1 216 120" fill="none" stroke="url(#tempArcGrad)" stroke-width="18" stroke-linecap="round" stroke-dasharray="301.6" stroke-dashoffset="301.6"/>
                  <text x="20" y="135" font-size="10" fill="#8B95A1" font-weight="600" text-anchor="middle">0℃</text>
                  <text x="120" y="16" font-size="10" fill="#8B95A1" font-weight="600" text-anchor="middle">50℃</text>
                  <text x="220" y="135" font-size="10" fill="#8B95A1" font-weight="600" text-anchor="middle">100℃</text>
                </svg>
                <div class="gauge-number" id="gaugeNumberWrap">
                  <span id="gaugeTempValue">--</span><span class="gauge-unit">℃</span>
                </div>
              </div>

              <div class="hero-summary" id="heroSummary">아직 집계 중이에요</div>
              <div class="hero-meta-line" id="heroMetaLine">최근 3시간 · 참여 0명 · --:-- 기준</div>
              <p class="hero-sub" id="heroOneLiner"></p>

              <!-- 최근 6시간 미니 꺾은선 스파크라인 (순수 SVG) -->
              <div class="sparkline-box">
                <div class="sparkline-header">
                  <span>최근 6시간 온도 추이</span>
                  <span class="sparkline-delta" id="sparklineDelta">1시간 전 대비 집계 중</span>
                </div>
                <svg id="sparklineSvg" viewBox="0 0 300 58" style="width:100%; height:auto; display:block;" aria-label="최근 6시간 온도 추이"></svg>
              </div>

              <div class="my-vote-row">
                <span class="my-vote-chip" id="myVoteChip">아직 내 기분을 안 찍었어요</span>
                <span class="verified-chip" id="myVerifiedBadge" style="display:none;">✓ 위치 확인</span>
                <button class="re-vote-btn" id="btnReVote">기분 바꾸기</button>
              </div>

              <!-- 선택형 이유 태그 4종 -->
              <div class="reason-tag-box" id="reasonTagBox">
                <div class="reason-tag-head">
                  <span id="reasonTagTitle">요즘 유독 그런 이유? (선택)</span>
                  <button class="reason-skip-btn" id="btnSkipReason">건너뛰기</button>
                </div>
                <div class="reason-chips" id="reasonChips"></div>
              </div>

              <div class="stacked-bar" id="stackedBar"></div>
              <div class="stacked-legend" id="stackedLegend"></div>
            </div>

            <!-- 전국 시·군 / 서울 25구 SVG 지도 카드 -->
            <div class="card">
              <div class="card-header-row">
                <h2 class="card-title" id="mapCardTitle">전국 시·군 온도 지도</h2>
                <div class="seg-toggle" role="tablist">
                  <button class="seg-btn active" id="tabMapNational" data-mapview="national">전국</button>
                  <button class="seg-btn" id="tabMapSeoul" data-mapview="seoul">서울 25구</button>
                </div>
              </div>

              <div class="map-canvas-box">
                <button class="map-back-btn" id="btnMapBack" style="display:none;">← 전국으로</button>
                <svg id="koreaMapSvg" class="map-svg" viewBox="0 0 340 430" role="img" aria-label="대한민국 시·군별 온도 지도"></svg>
                <div class="map-hint-pill" id="mapHintPill">서울 누르면 25구 확대</div>
              </div>

              <!-- 급상승 스파이크 경고 바 -->
              <div class="spike-alert-bar" id="spikeAlertBar">
                <span id="spikeAlertText">⚡ 단시간 투표 급증 · 완충 가중치 적용 중</span>
                <span style="font-size:10.5px; opacity:0.85;">왜곡 방어</span>
              </div>

              <!-- 실시간 익명 1줄 티커 -->
              <div class="live-ticker-bar" aria-live="polite">
                <span class="ticker-badge">LIVE</span>
                <span class="ticker-text" id="liveTickerText">아직 최근 기록이 없어요. 첫 온도를 남겨보세요.</span>
              </div>

              <div class="map-legend">
                <div class="legend-gradient-wrap">
                  <span>0℃</span>
                  <div class="legend-gradient-bar"></div>
                  <span>100℃</span>
                </div>
                <div class="legend-dashed">
                  <span class="dashed-swatch"></span>
                  <span>5명 미만(상위 평균)</span>
                </div>
              </div>

              <!-- 선택 도시 상세 요약 (탭 시 바텀시트) -->
              <div class="city-detail-box" id="cityDetailBox" role="button" tabindex="0" aria-label="선택 도시 상세 보기">
                <div class="city-detail-top">
                  <div class="city-name-wrap">
                    <span class="city-name" id="detailCityName">서울특별시</span>
                    <span class="city-sido" id="detailCitySido">서울특별시</span>
                    <span class="badge-spike" id="detailSpikeBadge" style="display:none;">급상승</span>
                  </div>
                  <span class="city-temp-badge" id="detailCityTemp">집계 중</span>
                </div>
                <div class="city-detail-desc" id="detailCityDesc">아직 이 지역의 투표가 없어요</div>
                <div class="city-bayes-line" id="detailBayesLine">표본 0명 · 아직 집계 중 (m=10 기준)</div>
                <div class="fallback-banner" id="detailFallbackBanner" style="display:none;"></div>
              </div>

              <!-- 베이지안 보정 TOP 5 가로 바 랭킹 -->
              <div class="ranking-list-card">
                <div class="ranking-head">
                  <span>🔥 뜨거운 도시 TOP 5</span>
                  <small>베이지안 보정(m=10) 기준</small>
                </div>
                <div id="hotTop5List" style="display:flex; flex-direction:column; gap:6px;"></div>
              </div>
            </div>

            <!-- 하이브리드 내 동네 선택·인증 카드 -->
            <div class="card">
              <div class="card-header-row" style="margin-bottom:4px;">
                <h2 class="card-title">내 동네 찍기</h2>
                <span style="font-size:11px; color:var(--text-caption); font-weight:600;">기본 무권한</span>
              </div>
              <p style="margin:0; font-size:12px; color:var(--text-secondary);">동네를 고르면 내 표가 해당 도시에 +1 반영돼요.</p>

              <!-- IP 추정 추천 칩 -->
              <div class="ip-suggest-box" id="ipSuggestBox" style="display:none;">
                <div class="ip-suggest-text" id="ipSuggestText"></div>
                <button class="ip-suggest-btn" id="btnAcceptIp">맞아요</button>
              </div>

              <!-- 선택형 현위치로 맞추기 버튼 -->
              <button class="gps-btn" id="btnOpenGpsSheet">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
                <span>현위치로 맞추기 (선택 · 좌표 즉시 폐기)</span>
              </button>

              <div class="cooldown-row">
                <span id="cooldownStatusText">동네 변경 잔여 2/2회 (하루 기준)</span>
                <span>기분 변경은 자유</span>
              </div>

              <!-- 검색창 1줄 -->
              <div class="search-box-wrap">
                <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
                <input type="text" class="search-input" id="regionSearchInput" placeholder="동네 검색 (예: 은평, 성남, 수원, 부산)" autocomplete="off" />
                <div class="autocomplete-list" id="autocompleteList"></div>
              </div>

              <!-- 시·도 → 시 2탭 칩 -->
              <div class="sido-2tap-wrap">
                <div class="sido-2tap-label">시·도 → 시 2탭 선택</div>
                <div class="quick-chips" id="sidoFilterChips"></div>
                <div class="quick-chips" id="cityOfSidoChips" style="margin-top:6px;"></div>
              </div>

              <div class="my-region-banner" id="myRegionBanner" style="display:none;">
                <span id="myRegionText">내 지역</span>
                <button class="my-region-clear" id="btnClearRegion">해제</button>
              </div>
            </div>

            <!-- 하단 작은 서비스 안내 링크 -->
            <div class="result-service-footer">
              <button type="button" class="result-service-link" id="btnOpenInfoFooter">서비스 안내</button>
            </div>
          </section>
        </div>

        <!-- 하단 고정 CTA (화면 2 전용) -->
        <div class="bottom-cta-bar" id="bottomCtaBar">
          <button class="btn-primary" id="btnOpenCard">한 장 카드로 저장·공유</button>
          <button class="btn-icon-sq" id="btnCopyTextCta" aria-label="텍스트 요약 복사" title="텍스트 복사">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
        </div>

        <!-- 도시 상세 바텀시트 -->
        <div class="sheet-backdrop" id="citySheet">
          <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="도시 상세 정보">
            <div class="sheet-handle"></div>
            <div class="sheet-header">
              <h3 class="sheet-title" id="sheetCityTitle">도시 정보</h3>
              <button class="ait-icon-btn" id="btnCloseCitySheet" aria-label="닫기">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div id="sheetCityBadges" style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:6px;"></div>
            <div class="detail-grid" id="sheetCityStats"></div>
            <div class="info-item" id="sheetCityNote" style="margin-bottom:14px;"></div>
            <button class="btn-primary" id="btnSetSheetCityAsMine" style="width:100%;">이 동네를 내 지역으로 찍기</button>
          </div>
        </div>

        <!-- 선택형 현위치 권한 안내 바텀시트 -->
        <div class="sheet-backdrop" id="gpsSheet">
          <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="현위치 맞추기 안내">
            <div class="sheet-handle"></div>
            <div class="sheet-header">
              <h3 class="sheet-title">현위치로 동네 맞추기</h3>
              <button class="ait-icon-btn" id="btnCloseGpsSheet" aria-label="닫기">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div class="info-list">
              <div class="info-item">
                <strong>좌표는 저장하지 않아요</strong>
                <span>브라우저 안에서만 GPS 좌표를 시·군·구 코드로 바꾼 뒤 원본 좌표는 즉시 폐기합니다. 서버에는 행정구역 코드와 위치 확인 여부만 전달됩니다.</span>
              </div>
              <div class="info-item">
                <strong>위치 확인 배지 부여</strong>
                <span>현위치로 맞추면 내 표 옆에 작은 <b>✓ 위치 확인</b> 배지가 붙습니다. 언제든 거부하거나 검색으로 바꿀 수 있어요.</span>
              </div>
            </div>
            <div class="sheet-actions-row">
              <button class="btn-secondary" id="btnCancelGps">나중에</button>
              <button class="btn-primary" id="btnConfirmGps">허용하고 맞추기</button>
            </div>
          </div>
        </div>

        <!-- IP 불일치 부드러운 확인 시트 -->
        <div class="sheet-backdrop" id="ipMismatchSheet">
          <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="지역 확인">
            <div class="sheet-handle"></div>
            <div class="sheet-header">
              <h3 class="sheet-title">지역 한 번만 확인해 주세요</h3>
              <button class="ait-icon-btn" id="btnCloseMismatchSheet" aria-label="닫기">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div class="info-item" style="margin-bottom:14px;">
              <strong id="mismatchHeadline">지금 접속 지역과 선택한 지역이 달라요.</strong>
              <span>출장·여행·통신사 오차일 수 있어요. 강제로 막지 않으니 원하시는 대로 선택하시면 됩니다.</span>
            </div>
            <div class="sheet-actions-row">
              <button class="btn-secondary" id="btnMismatchUseIp">IP 지역으로 변경</button>
              <button class="btn-primary" id="btnMismatchProceed">그대로 찍기</button>
            </div>
          </div>
        </div>

        <!-- 순수 Canvas 2D 캡처 카드 시트 -->
        <div class="sheet-backdrop" id="cardSheet">
          <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="캡처 카드 생성기">
            <div class="sheet-handle"></div>
            <div class="sheet-header">
              <h3 class="sheet-title">한 장 캡처 카드</h3>
              <button class="ait-icon-btn" id="btnCloseCardSheet" aria-label="닫기">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>

            <div class="card-options-row">
              <div class="seg-toggle" style="width:100%; justify-content:space-between;">
                <button class="seg-btn active" style="flex:1;" data-ratio="4:5">4:5 스레드</button>
                <button class="seg-btn" style="flex:1;" data-ratio="1:1">1:1 단톡방</button>
              </div>
              <div class="seg-toggle" style="width:100%; justify-content:space-between;">
                <button class="seg-btn active" style="flex:1;" data-theme="light">라이트</button>
                <button class="seg-btn" style="flex:1;" data-theme="dark">다크 히트</button>
              </div>
            </div>

            <div class="canvas-preview-wrap">
              <canvas id="shareCardCanvas" width="1080" height="1350"></canvas>
              <img id="longPressImg" alt="길게 눌러 저장할 캡처 카드 이미지" style="display:none;" />
              <div class="longpress-guide" id="longPressGuide" style="display:none;">
                길게 눌러 저장 / 캡처해서 공유하세요
              </div>
            </div>

            <div class="sheet-actions">
              <button class="btn-primary" id="btnDownloadCard">이미지 저장·공유하기</button>
              <div class="sheet-actions-row">
                <button class="btn-secondary" id="btnToggleLongPress">길게 눌러 저장 모드</button>
                <button class="btn-secondary" id="btnCopyCardText">한 줄 텍스트 복사</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 서비스 안내 바텀시트 -->
        <div class="sheet-backdrop" id="infoSheet">
          <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="서비스 안내">
            <div class="sheet-handle"></div>
            <div class="sheet-header">
              <h3 class="sheet-title">서비스 안내 · 집계 원칙</h3>
              <button class="ait-icon-btn" id="btnCloseInfoSheet" aria-label="닫기">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div class="info-list">
              <div class="info-item">
                <strong>익명 집계 · 원본 IP/GPS 미저장</strong>
                <span>로그인 없이 참여하며, 원본 IP와 GPS 좌표는 절대 저장하지 않습니다. 현위치 기능은 기기 내에서 행정구역 코드로만 변환한 뒤 좌표를 즉시 폐기하며, 중복 방지에는 일별 회전 솔트가 적용된 단방향 해시만 사용합니다.</span>
              </div>
              <div class="info-item">
                <strong>베이지안 평균(표본 보정 공식)</strong>
                <span>소수 장난 표로 랭킹이 왜곡되지 않도록 <b>(v / (v + m)) × R + (m / (v + m)) × C</b> 공식을 적용합니다. (v: 도시 표본수, R: 도시 원평균, C: 전국 평균, 기준 표본 m=10)</span>
              </div>
              <div class="info-item">
                <strong>소수 지역(5명 미만) 표기</strong>
                <span>표본 5명 미만 시·군·구는 상위 시·도 평균 온도를 반투명 점선으로 참고 표시하며, 상세 화면에서 '집계 중 · 시·도 평균 반영'으로 안내합니다.</span>
              </div>
              <div class="info-item">
                <strong>가벼운 일상 공감 서비스 · 문의처</strong>
                <span id="infoSupportContact">본 서비스는 의료·심리 진단 도구가 아닌 일상 공감 소셜 토이입니다.</span>
              </div>
            </div>
            <button class="btn-primary" id="btnConfirmInfo" style="width:100%;">확인했어요</button>
          </div>
        </div>

        <!-- 토스트 메시지 -->
        <div class="toast" id="toast" role="status" aria-live="polite">
          <span class="toast-text" id="toastText"></span>
          <button type="button" class="toast-action-btn" id="toastActionBtn" style="display:none;"></button>
        </div>
      </div>
    </main>
  </div>
  `;
}

function collectElements() {
  const ids = [
    'workspace', 'appScroll',
    'screenVote', 'voteLiveCount', 'voteDateTag', 'voteHeadline',
    'miniThermoStem', 'miniThermoBulb', 'miniThermoLabel', 'miniThermoValue', 'miniThermoFill',
    'voteButtonsContainer', 'voteDisclaimer', 'btnOpenInfo',
    'screenResult', 'heroDataBadge', 'resultStatusBadge',
    'gaugeActiveArc', 'gaugeNumberWrap', 'gaugeTempValue',
    'heroSummary', 'heroMetaLine', 'heroOneLiner',
    'sparklineSvg', 'sparklineDelta',
    'myVoteChip', 'myVerifiedBadge', 'btnReVote',
    'reasonTagBox', 'btnSkipReason', 'reasonChips',
    'stackedBar', 'stackedLegend',
    'mapCardTitle', 'tabMapNational', 'tabMapSeoul', 'btnMapBack', 'koreaMapSvg', 'mapHintPill',
    'spikeAlertBar', 'spikeAlertText', 'liveTickerText',
    'cityDetailBox', 'detailCityName', 'detailCitySido', 'detailSpikeBadge',
    'detailCityTemp', 'detailCityDesc', 'detailBayesLine', 'detailFallbackBanner',
    'hotTop5List',
    'ipSuggestBox', 'ipSuggestText', 'btnAcceptIp', 'btnOpenGpsSheet', 'cooldownStatusText',
    'regionSearchInput', 'autocompleteList', 'sidoFilterChips', 'cityOfSidoChips',
    'myRegionBanner', 'myRegionText', 'btnClearRegion',
    'btnOpenInfoFooter',
    'bottomCtaBar', 'btnOpenCard', 'btnCopyTextCta',
    'btnTopBack', 'btnTopInfo', 'btnTopClose',
    'citySheet', 'btnCloseCitySheet', 'sheetCityTitle', 'sheetCityBadges', 'sheetCityStats', 'sheetCityNote', 'btnSetSheetCityAsMine',
    'gpsSheet', 'btnCloseGpsSheet', 'btnCancelGps', 'btnConfirmGps',
    'ipMismatchSheet', 'btnCloseMismatchSheet', 'mismatchHeadline', 'btnMismatchUseIp', 'btnMismatchProceed',
    'cardSheet', 'btnCloseCardSheet', 'shareCardCanvas', 'longPressImg', 'longPressGuide',
    'btnDownloadCard', 'btnToggleLongPress', 'btnCopyCardText',
    'infoSheet', 'btnCloseInfoSheet', 'btnConfirmInfo', 'infoSupportContact',
    'toast', 'toastText', 'toastActionBtn',
  ];
  const els = {};
  ids.forEach((id) => {
    els[id] = document.getElementById(id);
  });
  return els;
}

function initApp() {
  const root = document.getElementById('app');
  renderAppShell(root);
  const els = collectElements();

  const liveApi = isLiveApiEnabled();
  const isDevSim = import.meta.env.DEV && !liveApi;
  const anonToken = getAnonToken();

  let userState = loadUserState();
  let apiState = createEmptyApiState();
  let currentVm = null;
  let screen = 'vote';
  let mapView = 'national';
  let selectedCityId = 'seongnam';
  let reasonSkipped = false;
  let pendingRegionId = null;
  let devPanelCtrl = null;
  let simModule = null;
  let pollTimer = null;
  let toastTimer = null;

  const devState = {
    scenarioId: getAutoScenarioId(),
    buttonMode: 4,
    sampleMode: 'active',
    spikeEnabled: false,
    ipRegionId: 's_eunpyeong',
  };

  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    const mockMode = params.get('mock');
    if (mockMode === 'empty' || mockMode === 'cold' || mockMode === 'active') {
      devState.sampleMode = mockMode;
    }
    const scParam = params.get('scenario');
    if (scParam && ['sat_pm', 'mon_am', 'wed_pm', 'fri_night'].includes(scParam)) {
      devState.scenarioId = scParam;
    }
  }

  function showToast(msg, action = null) {
    els.toastText.textContent = msg;
    if (action && action.label && typeof action.onClick === 'function') {
      els.toastActionBtn.textContent = action.label;
      els.toastActionBtn.style.display = 'inline-flex';
      els.toastActionBtn.onclick = () => {
        els.toast.classList.remove('show', 'has-action');
        action.onClick();
      };
      els.toast.classList.add('has-action');
    } else {
      els.toastActionBtn.style.display = 'none';
      els.toastActionBtn.onclick = null;
      els.toast.classList.remove('has-action');
    }

    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => els.toast.classList.remove('show', 'has-action'),
      action ? 4200 : 2400,
    );
  }

  function recomputeViewModel() {
    const scenarioId = import.meta.env.DEV ? devState.scenarioId : getAutoScenarioId();
    const buttonMode = import.meta.env.DEV ? devState.buttonMode : 4;
    currentVm = buildViewModel(apiState, {
      scenarioId,
      buttonMode,
      isSimulation: isDevSim,
    });
    return currentVm;
  }

  function refreshSimulationState() {
    if (isDevSim && simModule) {
      apiState = simModule.buildSimApiState({
        scenarioId: devState.scenarioId,
        sampleMode: devState.sampleMode,
        spikeEnabled: devState.spikeEnabled,
        ipRegionId: devState.ipRegionId,
        userState,
      });
    }
  }

  function renderCurrentScreen(withAnim = false) {
    const vm = recomputeViewModel();
    if (screen === 'vote') {
      renderVotePanel(els, vm, userState, { onVote: handleVote });
      return;
    }

    renderHeroResult(
      els,
      vm,
      userState,
      {
        isReasonSkipped: () => reasonSkipped,
        onSelectReason: handleSelectReason,
      },
      withAnim,
    );

    const pool = mapView === 'seoul' ? vm.seoDistricts : vm.natCities;
    const validSelected = pool.find((c) => c.id === selectedCityId) || pool[0];
    if (validSelected) selectedCityId = validSelected.id;

    renderKoreaMap(
      els,
      vm,
      { mapView, selectedCityId, myRegionId: userState.myRegionId },
      {
        onCellClick: (cid, isSeoul) => {
          if (!isSeoul && cid === 'seoul') {
            mapView = 'seoul';
            selectedCityId = userState.myRegionId && userState.myRegionId.startsWith('s_') ? userState.myRegionId : 's_gangnam';
            renderCurrentScreen(false);
            showToast('서울 25개 구로 확대했어요!');
            return;
          }
          selectedCityId = cid;
          renderCurrentScreen(false);
          openCityDetailSheet(els, currentVm, cid, {
            onRequestSelectRegion: requestSelectRegion,
          });
        },
        onRankClick: (id) => {
          mapView = id.startsWith('s_') ? 'seoul' : 'national';
          selectedCityId = id;
          renderCurrentScreen(false);
          openCityDetailSheet(els, currentVm, id, {
            onRequestSelectRegion: requestSelectRegion,
          });
        },
      },
    );

    renderRegionCard(els, vm, userState, {
      onSidoFilterChange: (sido) => {
        userState.selectedSidoFilter = sido;
        saveUserState(userState);
        renderCurrentScreen(false);
      },
      onRequestSelectRegion: requestSelectRegion,
    });
  }

  function goScreen(target, withAnim = false) {
    if (target === 'card') {
      if (screen !== 'result') goScreen('result', false);
      captureModal.open();
      return;
    }
    screen = target;
    els.screenVote.classList.toggle('active', target === 'vote');
    els.screenResult.classList.toggle('active', target === 'result');
    els.bottomCtaBar.classList.toggle('visible', target === 'result');
    els.appScroll.scrollTop = 0;
    devPanelCtrl?.setActiveScreen(target);
    renderCurrentScreen(withAnim);
  }

  async function refreshFromServer() {
    if (!liveApi) return;
    try {
      const data = await fetchState();
      apiState = data;
      renderCurrentScreen(false);
      if (captureModal.isOpen()) captureModal.refresh();
    } catch (err) {
      showToast(err.message || ERROR_MESSAGES.NETWORK_ERROR, {
        label: '재시도',
        onClick: refreshFromServer,
      });
    }
  }

  function resolveVoteRegion(preferredRegionId) {
    return (
      preferredRegionId ||
      userState.myRegionId ||
      apiState.suggestedRegionCode ||
      'seoul'
    );
  }

  async function handleVote(moodId) {
    const prevApiState = apiState;
    const prevUserState = { ...userState };
    const isReplace = isWithinReplaceWindow(userState.votedAt) && Boolean(userState.selectedVoteId);
    const regionCode = resolveVoteRegion(null);

    userState.selectedVoteId = moodId;
    userState.votedAt = Date.now();
    reasonSkipped = false;
    saveUserState(userState);

    if (isDevSim) {
      refreshSimulationState();
      resetTickerIndex();
      goScreen('result', true);
      showToast(isReplace ? '기분을 변경했어요!' : '내 온도를 반영했어요!');
      return;
    }

    // 낙관적 업데이트 (+1 또는 교체)
    apiState = applyOptimisticVote(apiState, {
      mood: moodId,
      prevMood: prevUserState.selectedVoteId,
      regionCode,
      prevRegionCode: prevUserState.myRegionId || apiState.suggestedRegionCode || 'seoul',
      isReplace,
      reasonTag: userState.selectedReasonId,
    });
    resetTickerIndex();
    goScreen('result', true);

    if (!liveApi) {
      // 프로덕션에서 VITE_API_BASE_URL 미설정 시 낙관적 상태를 유지하지 않고 정직하게 안내
      apiState = prevApiState;
      userState = prevUserState;
      saveUserState(userState);
      renderCurrentScreen(false);
      showToast(ERROR_MESSAGES.CONFIG_ERROR);
      return;
    }

    try {
      const res = await submitVote({
        anonToken,
        mood: moodId,
        regionCode,
        locationVerified: userState.isLocationVerified,
        reasonTag: userState.selectedReasonId,
      });
      userState.voteId = res.voteId || userState.voteId;
      if (typeof res.regionChangesLeft === 'number') {
        userState.regionChangesLeft = res.regionChangesLeft;
      }
      userState.cooldownUntil = res.cooldownUntil ?? null;
      saveUserState(userState);

      if (res.stateSummary) {
        apiState = mergeVoteSummary(apiState, res.stateSummary);
      }
      renderCurrentScreen(false);
      if (res.replaced) {
        showToast('최근 기분을 새 온도로 바꿨어요!');
      }
      // 지역/스파크라인/티커도 최신 서버 상태로 동기화
      fetchState()
        .then((fresh) => {
          apiState = fresh;
          renderCurrentScreen(false);
        })
        .catch(() => {
          // 다음 폴링에서 동기화
        });
    } catch (err) {
      apiState = prevApiState;
      userState = prevUserState;
      saveUserState(userState);
      renderCurrentScreen(false);
      if (err.code === 'REGION_COOLDOWN') {
        userState.regionChangesLeft = 0;
        saveUserState(userState);
        renderCurrentScreen(false);
        showToast(err.message || ERROR_MESSAGES.REGION_COOLDOWN);
      } else {
        showToast(err.message || ERROR_MESSAGES.NETWORK_ERROR, {
          label: '재시도',
          onClick: () => handleVote(moodId),
        });
      }
    }
  }

  async function handleSelectReason(reasonTag) {
    const prevReason = userState.selectedReasonId;
    userState.selectedReasonId = reasonTag;
    saveUserState(userState);

    if (isDevSim) {
      refreshSimulationState();
      renderCurrentScreen(false);
      showToast(`이유 태그 '${getReasonLabel(reasonTag)}' 반영!`);
      return;
    }

    renderCurrentScreen(false);
    const label = getReasonLabel(reasonTag);

    if (!liveApi || !userState.voteId) {
      showToast(`이유 태그 '${label}' 선택됨`);
      return;
    }

    try {
      await submitReason({
        anonToken,
        voteId: userState.voteId,
        reasonTag,
      });
      showToast(`이유 태그 '${label}' 반영!`);
    } catch (err) {
      userState.selectedReasonId = prevReason;
      saveUserState(userState);
      renderCurrentScreen(false);
      showToast(err.message || ERROR_MESSAGES.INTERNAL_ERROR, {
        label: '재시도',
        onClick: () => handleSelectReason(reasonTag),
      });
    }
  }

  function requestSelectRegion(regionId, verifiedByGps) {
    const targetRegion = getRegionById(regionId);
    if (!targetRegion) return;

    if (userState.myRegionId !== regionId && userState.regionChangesLeft <= 0) {
      showToast(ERROR_MESSAGES.REGION_COOLDOWN);
      return;
    }

    const suggested = currentVm?.suggestedRegion || null;
    const isFar = !verifiedByGps && suggested && suggested.sido !== targetRegion.sido;
    if (isFar) {
      pendingRegionId = regionId;
      openMismatchSheet(els, suggested, targetRegion);
      return;
    }
    applySelectRegion(regionId, verifiedByGps);
  }

  async function applySelectRegion(regionId, verifiedByGps) {
    const targetRegion = getRegionById(regionId);
    if (!targetRegion) return;

    const prevApiState = apiState;
    const prevUserState = { ...userState };
    const changed = userState.myRegionId !== regionId;

    userState.myRegionId = regionId;
    userState.isLocationVerified = Boolean(verifiedByGps);
    mapView = regionId.startsWith('s_') ? 'seoul' : 'national';
    selectedCityId = regionId;
    clearRegionSearch(els);

    if (isDevSim) {
      if (changed) {
        userState.regionChangesLeft = Math.max(0, userState.regionChangesLeft - 1);
      }
      saveUserState(userState);
      refreshSimulationState();
      renderCurrentScreen(false);
      showToast(`${targetRegion.name} 선택 완료${verifiedByGps ? ' (위치 확인)' : ''}`);
      return;
    }

    // 아직 투표하지 않은 상태라면 로컬에만 지역 저장
    if (!userState.selectedVoteId) {
      saveUserState(userState);
      renderCurrentScreen(false);
      showToast(`${targetRegion.name} 선택 완료${verifiedByGps ? ' (위치 확인)' : ''}`);
      return;
    }

    if (!liveApi) {
      saveUserState(userState);
      renderCurrentScreen(false);
      showToast(`${targetRegion.name} 선택됨 (서버 연결 필요)`);
      return;
    }

    // 이미 투표한 상태라면 POST /api/vote 로 교체(upsert) + 서버 쿨다운 검증
    apiState = applyOptimisticVote(apiState, {
      mood: userState.selectedVoteId,
      prevMood: userState.selectedVoteId,
      regionCode: regionId,
      prevRegionCode: prevUserState.myRegionId,
      isReplace: true,
      reasonTag: userState.selectedReasonId,
    });
    renderCurrentScreen(false);

    try {
      const res = await submitVote({
        anonToken,
        mood: userState.selectedVoteId,
        regionCode: regionId,
        locationVerified: Boolean(verifiedByGps),
        reasonTag: userState.selectedReasonId,
      });
      userState.voteId = res.voteId || userState.voteId;
      userState.votedAt = Date.now();
      if (typeof res.regionChangesLeft === 'number') {
        userState.regionChangesLeft = res.regionChangesLeft;
      }
      userState.cooldownUntil = res.cooldownUntil ?? null;
      saveUserState(userState);
      if (res.stateSummary) {
        apiState = mergeVoteSummary(apiState, res.stateSummary);
      }
      renderCurrentScreen(false);
      showToast(`${targetRegion.name} 선택 완료${verifiedByGps ? ' (위치 확인)' : ''}`);
      fetchState()
        .then((fresh) => {
          apiState = fresh;
          renderCurrentScreen(false);
        })
        .catch(() => {});
    } catch (err) {
      apiState = prevApiState;
      userState = prevUserState;
      if (err.code === 'REGION_COOLDOWN') {
        userState.regionChangesLeft = 0;
        saveUserState(userState);
        renderCurrentScreen(false);
        showToast(err.message || ERROR_MESSAGES.REGION_COOLDOWN);
      } else {
        saveUserState(userState);
        renderCurrentScreen(false);
        showToast(err.message || ERROR_MESSAGES.NETWORK_ERROR, {
          label: '재시도',
          onClick: () => applySelectRegion(regionId, verifiedByGps),
        });
      }
    }
  }

  // 모달 생성
  const captureModal = createCaptureModal(els, {
    getViewModel: () => currentVm || recomputeViewModel(),
    getUserState: () => userState,
    showToast,
    onOpenChange: (isOpen) => {
      devPanelCtrl?.setActiveScreen(isOpen ? 'card' : screen);
    },
  });
  const serviceInfoModal = createServiceInfoModal(els);

  // 상단/공통 이벤트 바인딩
  els.btnTopBack.addEventListener('click', () => {
    const openSheet = document.querySelector('.sheet-backdrop.open');
    if (openSheet) {
      if (openSheet.id === 'cardSheet') captureModal.close();
      else openSheet.classList.remove('open');
      return;
    }
    if (screen === 'result') goScreen('vote', false);
    else showToast('첫 화면이에요');
  });
  els.btnTopInfo.addEventListener('click', serviceInfoModal.open);
  els.btnTopClose.addEventListener('click', () => showToast('앱인토스 닫기 버튼'));
  els.btnOpenInfo.addEventListener('click', serviceInfoModal.open);
  els.btnOpenInfoFooter.addEventListener('click', serviceInfoModal.open);
  els.btnReVote.addEventListener('click', () => goScreen('vote', false));
  els.btnSkipReason.addEventListener('click', () => {
    reasonSkipped = true;
    renderCurrentScreen(false);
  });

  // 지도 이벤트
  els.cityDetailBox.addEventListener('click', () => {
    if (currentVm) {
      openCityDetailSheet(els, currentVm, selectedCityId, {
        onRequestSelectRegion: requestSelectRegion,
      });
    }
  });
  els.btnCloseCitySheet.addEventListener('click', () => els.citySheet.classList.remove('open'));
  els.tabMapNational.addEventListener('click', () => {
    mapView = 'national';
    selectedCityId = 'seongnam';
    renderCurrentScreen(false);
  });
  els.tabMapSeoul.addEventListener('click', () => {
    mapView = 'seoul';
    selectedCityId = userState.myRegionId && userState.myRegionId.startsWith('s_') ? userState.myRegionId : 's_gangnam';
    renderCurrentScreen(false);
  });
  els.btnMapBack.addEventListener('click', () => {
    mapView = 'national';
    selectedCityId = 'seoul';
    renderCurrentScreen(false);
  });

  // 동네 선택 이벤트
  els.btnAcceptIp.addEventListener('click', () => {
    if (currentVm?.suggestedRegionCode) {
      applySelectRegion(currentVm.suggestedRegionCode, false);
    }
  });
  els.btnOpenGpsSheet.addEventListener('click', () => els.gpsSheet.classList.add('open'));
  els.btnCloseGpsSheet.addEventListener('click', () => els.gpsSheet.classList.remove('open'));
  els.btnCancelGps.addEventListener('click', () => els.gpsSheet.classList.remove('open'));
  els.btnConfirmGps.addEventListener('click', async () => {
    els.gpsSheet.classList.remove('open');
    const result = await resolveGpsRegion({
      isSimulation: isDevSim,
      suggestedRegionCode: currentVm?.suggestedRegionCode,
    });
    if (result.ok) {
      applySelectRegion(result.regionId, true);
    } else {
      showToast(result.message);
    }
  });

  els.btnCloseMismatchSheet.addEventListener('click', () => els.ipMismatchSheet.classList.remove('open'));
  els.btnMismatchUseIp.addEventListener('click', () => {
    els.ipMismatchSheet.classList.remove('open');
    if (currentVm?.suggestedRegionCode) {
      applySelectRegion(currentVm.suggestedRegionCode, false);
    }
  });
  els.btnMismatchProceed.addEventListener('click', () => {
    els.ipMismatchSheet.classList.remove('open');
    if (pendingRegionId) {
      applySelectRegion(pendingRegionId, false);
      pendingRegionId = null;
    }
  });

  bindRegionSearch(els, { onRequestSelectRegion: requestSelectRegion });

  els.btnClearRegion.addEventListener('click', () => {
    userState.myRegionId = null;
    userState.isLocationVerified = false;
    saveUserState(userState);
    if (isDevSim) refreshSimulationState();
    renderCurrentScreen(false);
    showToast('내 지역 설정을 해제했어요');
  });

  // 바텀시트 백드롭 닫기
  document.querySelectorAll('.sheet-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) {
        if (bd.id === 'cardSheet') captureModal.close();
        else bd.classList.remove('open');
      }
    });
  });

  // 캡처 카드 CTA
  els.btnOpenCard.addEventListener('click', () => captureModal.open());
  els.btnCopyTextCta.addEventListener('click', () => {
    copyTextSafe(buildShareSummaryText(recomputeViewModel(), userState), showToast);
  });

  // 실시간 티커 순환
  startTickerLoop(els.liveTickerText);

  // 초기 화면 렌더 및 데이터 부트스트랩
  recomputeViewModel();
  renderCurrentScreen(false);

  if (liveApi) {
    refreshFromServer();
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') refreshFromServer();
    }, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshFromServer();
    });
  }

  // DEV 전용 검토 패널 및 시뮬레이터 (프로덕션 빌드에서 완전히 제거됨)
  if (import.meta.env.DEV) {
    Promise.all([
      import('./dev/reviewPanel.js'),
      isDevSim ? import('./dev/simData.js') : Promise.resolve(null),
    ]).then(([{ mountReviewPanel }, sim]) => {
      if (sim) {
        simModule = sim;
        refreshSimulationState();
        renderCurrentScreen(false);
      }

      devPanelCtrl = mountReviewPanel(els.workspace, {
        isLiveApi: liveApi,
        devState,
        callbacks: {
          onScenarioChange: (scId) => {
            devState.scenarioId = scId;
            if (isDevSim) refreshSimulationState();
            renderCurrentScreen(true);
            if (captureModal.isOpen()) captureModal.refresh();
          },
          onButtonModeChange: (mode) => {
            devState.buttonMode = mode;
            if (mode === 3 && userState.selectedVoteId === 'home') {
              userState.selectedVoteId = 'hold';
              saveUserState(userState);
            }
            renderCurrentScreen(false);
            if (captureModal.isOpen()) captureModal.refresh();
          },
          onSampleModeChange: (mode) => {
            devState.sampleMode = mode;
            if (isDevSim) refreshSimulationState();
            resetTickerIndex();
            renderCurrentScreen(false);
            if (captureModal.isOpen()) captureModal.refresh();
            const label =
              mode === 'empty'
                ? '0표(null) 콜드스타트 상태예요'
                : mode === 'cold'
                  ? '초기 폴백 모드예요'
                  : '활발한 표본 충분 모드예요';
            showToast(label);
          },
          onToggleSpike: () => {
            devState.spikeEnabled = !devState.spikeEnabled;
            if (isDevSim) refreshSimulationState();
            renderCurrentScreen(false);
            showToast(devState.spikeEnabled ? '성남시 급상승 스파이크 적용됨!' : '스파이크 해제');
            return devState.spikeEnabled;
          },
          onIpRegionChange: (regionId) => {
            devState.ipRegionId = regionId;
            if (isDevSim) refreshSimulationState();
            renderCurrentScreen(false);
            const r = getRegionById(regionId);
            showToast(r ? `IP 추정 지역: ${r.name}` : 'IP 추정 지역: 없음(null)');
          },
          onGoScreen: (target) => goScreen(target, true),
          onResetCooldown: () => {
            userState.regionChangesLeft = MAX_REGION_CHANGES;
            userState.cooldownUntil = null;
            saveUserState(userState);
            renderCurrentScreen(false);
            showToast('동네 변경 쿨다운을 초기화했어요');
          },
          onResetAll: () => {
            userState = clearUserState();
            reasonSkipped = false;
            devState.scenarioId = getAutoScenarioId();
            devState.buttonMode = 4;
            devState.sampleMode = 'active';
            devState.spikeEnabled = false;
            devState.ipRegionId = 's_eunpyeong';
            if (isDevSim) refreshSimulationState();
            devPanelCtrl?.syncControls(devState);
            goScreen('vote', false);
            showToast('상태를 초기화했어요');
          },
        },
      });
    });
  }

  void pollTimer;
}

initApp();
