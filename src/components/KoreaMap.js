import {
  getNationalMapGeometry,
  getSeoulMapGeometry,
  NAT_VIEWBOX,
  polyToPath,
  SEO_VIEWBOX,
} from '../data/mapGeometry.js';
import {
  BAYES_M,
  EMPTY_MAP_FILL,
  formatTempText,
  getTempColor,
  isValidTemp,
} from '../lib/bayesian.js';

let tickerTimer = null;
let tickerIdx = 0;
let lastTickerList = [];

const EMPTY_TICKER_MESSAGE = '아직 최근 기록이 없어요. 첫 온도를 남겨보세요.';

export function startTickerLoop(tickerEl) {
  stopTickerLoop();
  tickerTimer = setInterval(() => {
    if (!tickerEl || lastTickerList.length <= 1) return;
    tickerIdx = (tickerIdx + 1) % lastTickerList.length;
    tickerEl.style.animation = 'none';
    void tickerEl.offsetWidth;
    tickerEl.textContent = lastTickerList[tickerIdx];
    tickerEl.style.animation = 'tickerFade 0.3s ease';
  }, 3600);
}

export function stopTickerLoop() {
  if (tickerTimer) {
    clearInterval(tickerTimer);
    tickerTimer = null;
  }
}

export function syncTicker(tickerEl, tickerItems) {
  const list = Array.isArray(tickerItems) ? tickerItems : [];
  lastTickerList = list;
  if (!tickerEl) return;
  if (list.length === 0) {
    tickerIdx = 0;
    tickerEl.textContent = EMPTY_TICKER_MESSAGE;
    return;
  }
  if (tickerIdx >= list.length) tickerIdx = 0;
  tickerEl.textContent = list[tickerIdx];
}

export function resetTickerIndex() {
  tickerIdx = 0;
}

function getCellFill(region) {
  if (region.displayTemp === null) {
    return { fill: EMPTY_MAP_FILL, opacity: '0.55', isEmpty: true };
  }
  return {
    fill: getTempColor(region.displayTemp),
    opacity: region.isFallback ? '0.45' : '0.92',
    isEmpty: false,
  };
}

export function renderKoreaMap(els, vm, uiState, handlers) {
  const svg = els.koreaMapSvg;
  const isSeoul = uiState.mapView === 'seoul';
  svg.setAttribute(
    'viewBox',
    isSeoul ? `0 0 ${SEO_VIEWBOX.width} ${SEO_VIEWBOX.height}` : `0 0 ${NAT_VIEWBOX.width} ${NAT_VIEWBOX.height}`,
  );
  els.mapCardTitle.textContent = isSeoul ? '서울 25개 자치구 온도 지도' : '전국 시·군 온도 지도';
  els.tabMapNational.classList.toggle('active', !isSeoul);
  els.tabMapSeoul.classList.toggle('active', isSeoul);
  els.btnMapBack.style.display = isSeoul ? 'inline-flex' : 'none';
  els.mapHintPill.textContent = isSeoul ? '구를 눌러 상세 비교 확인' : '서울 누르면 25구 확대';

  let html = '';
  if (!isSeoul) {
    const geom = getNationalMapGeometry();
    const cityMap = new Map(vm.natCities.map((c) => [c.id, c]));
    html += `
      <defs>
        <clipPath id="clipMainland"><path d="${geom.mainlandPath}"/></clipPath>
        <clipPath id="clipJeju"><path d="${geom.jejuPath}"/></clipPath>
      </defs>
      <path d="${geom.mainlandPath}" fill="#E5E8EB"/>
      <path d="${geom.jejuPath}" fill="#E5E8EB"/>
      <g clip-path="url(#clipMainland)">
    `;

    geom.cellsMain.forEach((cell) => {
      const city = cityMap.get(cell.id);
      if (!city) return;
      const isSel = uiState.selectedCityId === city.id;
      const isMy =
        uiState.myRegionId === city.id ||
        (city.id === 'seoul' && Boolean(uiState.myRegionId && uiState.myRegionId.startsWith('s_')));
      const { fill, opacity, isEmpty } = getCellFill(city);
      const dashed = city.isFallback || isEmpty;
      const stroke = isSel
        ? '#191F28'
        : city.isSpike
          ? '#BE123C'
          : dashed
            ? '#6B7684'
            : 'rgba(255,255,255,0.85)';
      const dashAttr = dashed ? 'stroke-dasharray="2.5 2"' : '';
      html += `<path class="map-cell" data-city-id="${city.id}" d="${polyToPath(cell.poly)}" fill="${fill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${isSel || city.isSpike ? '2.4' : '0.9'}" ${dashAttr}/>`;
      if (isMy) {
        const p = geom.project(city.lon, city.lat);
        html += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="#191F28" stroke="#FFFFFF" stroke-width="1.6" pointer-events="none"/>`;
      }
    });

    html += `</g><g clip-path="url(#clipJeju)">`;
    geom.cellsJeju.forEach((cell) => {
      const city = cityMap.get(cell.id);
      if (!city) return;
      const isSel = uiState.selectedCityId === city.id;
      const { fill, opacity, isEmpty } = getCellFill(city);
      const dashed = city.isFallback || isEmpty;
      const stroke = isSel ? '#191F28' : dashed ? '#6B7684' : 'rgba(255,255,255,0.85)';
      const dashAttr = dashed ? 'stroke-dasharray="2.5 2"' : '';
      html += `<path class="map-cell" data-city-id="${city.id}" d="${polyToPath(cell.poly)}" fill="${fill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${isSel ? '2.2' : '0.9'}" ${dashAttr}/>`;
    });

    const gyeongbukAvg = vm.provinces?.['경상북도']?.avgTemp ?? null;
    const islandColor = gyeongbukAvg === null ? EMPTY_MAP_FILL : getTempColor(gyeongbukAvg);
    html += `</g>
      <path d="${geom.mainlandPath}" fill="none" stroke="rgba(25,31,40,0.22)" stroke-width="1.2" pointer-events="none"/>
      <path d="${geom.jejuPath}" fill="none" stroke="rgba(25,31,40,0.22)" stroke-width="1.2" pointer-events="none"/>
      <circle cx="${geom.ulleung[0].toFixed(1)}" cy="${geom.ulleung[1].toFixed(1)}" r="3.6" fill="${islandColor}" stroke="#FFFFFF" stroke-width="1"/>
      <circle cx="${geom.dokdo[0].toFixed(1)}" cy="${geom.dokdo[1].toFixed(1)}" r="2" fill="${islandColor}" stroke="#FFFFFF" stroke-width="0.7"/>
    `;

    ['seoul', 'seongnam', 'gangneung', 'daejeon', 'daegu', 'gwangju', 'busan', 'jeju_city'].forEach((id) => {
      const c = cityMap.get(id);
      if (!c) return;
      const [lx, ly] = geom.project(c.lon, c.lat);
      const label = c.isSpike ? `⚡${c.short}` : c.short;
      html += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" font-size="9.2" font-weight="800" fill="#FFFFFF" stroke="rgba(25,31,40,0.68)" stroke-width="2.4" paint-order="stroke" text-anchor="middle" pointer-events="none">${label}</text>`;
    });
  } else {
    const geom = getSeoulMapGeometry();
    const distMap = new Map(vm.seoDistricts.map((d) => [d.id, d]));
    html += `<defs><clipPath id="clipSeoul"><path d="${geom.outlinePath}"/></clipPath></defs><path d="${geom.outlinePath}" fill="#E5E8EB"/><g clip-path="url(#clipSeoul)">`;

    geom.cells.forEach((cell) => {
      const d = distMap.get(cell.id);
      if (!d) return;
      const isSel = uiState.selectedCityId === d.id;
      const isMy = uiState.myRegionId === d.id;
      const { fill, opacity, isEmpty } = getCellFill(d);
      const dashed = d.isFallback || isEmpty;
      const stroke = isSel
        ? '#191F28'
        : d.isSpike
          ? '#BE123C'
          : dashed
            ? '#6B7684'
            : 'rgba(255,255,255,0.9)';
      const dashAttr = dashed ? 'stroke-dasharray="2.5 2"' : '';
      html += `<path class="map-cell" data-city-id="${d.id}" d="${polyToPath(cell.poly)}" fill="${fill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${isSel || d.isSpike ? '2.4' : '1.1'}" ${dashAttr}/>`;
      if (isMy) {
        const p = geom.project(d.lon, d.lat);
        html += `<circle cx="${p[0].toFixed(1)}" cy="${(p[1] - 9).toFixed(1)}" r="4" fill="#191F28" stroke="#FFFFFF" stroke-width="1.4" pointer-events="none"/>`;
      }
    });

    html += `<path d="${geom.riverPath}" fill="none" stroke="#DCEBFF" stroke-width="11" stroke-linecap="round" pointer-events="none"/><path d="${geom.riverPath}" fill="none" stroke="#9FC5FE" stroke-width="5.5" stroke-linecap="round" pointer-events="none"/></g><path d="${geom.outlinePath}" fill="none" stroke="rgba(25,31,40,0.28)" stroke-width="1.5" pointer-events="none"/>`;

    vm.seoDistricts.forEach((d) => {
      const [lx, ly] = geom.project(d.lon, d.lat);
      html += `<text x="${lx.toFixed(1)}" y="${(ly + 2.5).toFixed(1)}" font-size="8.4" font-weight="800" fill="#FFFFFF" stroke="rgba(25,31,40,0.68)" stroke-width="2.2" paint-order="stroke" text-anchor="middle" pointer-events="none">${d.short}</text>`;
    });
  }

  svg.innerHTML = html;
  svg.querySelectorAll('.map-cell').forEach((path) => {
    const cid = path.getAttribute('data-city-id');
    path.addEventListener('click', () => {
      handlers.onCellClick(cid, isSeoul);
    });
  });

  // 급상승 스파이크 알림 바
  if (vm.spikedRegions.length > 0) {
    const names = vm.spikedRegions.slice(0, 2).map((r) => r.name).join(', ');
    els.spikeAlertBar.classList.add('show');
    if (els.spikeAlertText) {
      els.spikeAlertText.textContent = `⚡ ${names} 단시간 투표 급증 · 완충 가중치 적용 중`;
    }
  } else {
    els.spikeAlertBar.classList.remove('show');
  }

  // 티커 동기화
  syncTicker(els.liveTickerText, vm.tickerItems);

  // 선택 도시 요약 카드
  const pool = isSeoul ? vm.seoDistricts : vm.natCities;
  const selCity = pool.find((c) => c.id === uiState.selectedCityId) || pool[0];
  if (selCity) {
    els.detailCityName.textContent = selCity.name;
    els.detailCitySido.textContent = selCity.sido;
    els.detailSpikeBadge.style.display = selCity.isSpike ? 'inline-block' : 'none';

    const hasDisplayTemp = selCity.displayTemp !== null;
    els.detailCityTemp.textContent = hasDisplayTemp ? formatTempText(selCity.displayTemp, 0) : '집계 중';
    els.detailCityTemp.style.background = getTempColor(selCity.displayTemp);

    const reasonText = selCity.topReasonLabel ? `1위 이유 '${selCity.topReasonLabel}'` : '이유 집계 중';
    els.detailCityDesc.textContent =
      selCity.votes > 0
        ? `표본 ${selCity.votes.toLocaleString()}명 · ${reasonText} · 탭해서 상세 비교`
        : '아직 이 지역의 투표가 없어요 · 탭해서 내 동네로 찍기';

    if (selCity.rawTemp !== null && selCity.adjustedTemp !== null && !selCity.isFallback) {
      els.detailBayesLine.textContent = `원평균 ${formatTempText(selCity.rawTemp, 1)} → 보정 ${formatTempText(selCity.adjustedTemp, 1)} (표본 ${selCity.votes}명, m=${BAYES_M})`;
    } else if (selCity.rawTemp !== null) {
      els.detailBayesLine.textContent = `원평균 ${formatTempText(selCity.rawTemp, 1)} · 표본 ${selCity.votes}명 (5명 이상부터 베이지안 랭킹 반영)`;
    } else {
      els.detailBayesLine.textContent = `표본 0명 · 아직 집계 중 (m=${BAYES_M} 기준)`;
    }

    if (selCity.isFallback) {
      els.detailFallbackBanner.style.display = 'inline-flex';
      els.detailFallbackBanner.textContent =
        selCity.parentAvg !== null
          ? `집계 중 · 시·도 평균 반영 (${selCity.sido} ${formatTempText(selCity.parentAvg, 1)})`
          : '집계 중 · 아직 표본이 충분하지 않아요';
    } else {
      els.detailFallbackBanner.style.display = 'none';
    }
  }

  // 베이지안 TOP 5 리스트
  if (vm.hotTop5.length === 0) {
    els.hotTop5List.innerHTML = `<div class="ranking-empty">표본 5명 이상 집계된 도시가 아직 없어요.<br/>투표가 모이면 베이지안 보정(m=${BAYES_M}) 순위가 여기에 표시돼요.</div>`;
  } else {
    els.hotTop5List.innerHTML = vm.hotTop5
      .map(
        (c, idx) => `
        <button type="button" class="rank-bar-item" data-rank-id="${c.id}">
          <div class="rank-bar-top">
            <span class="rank-bar-left"><span class="rank-num">${idx + 1}</span>${c.name}${c.isSpike ? ' <span class="badge-spike">급상승</span>' : ''}</span>
            <span class="rank-bar-right" style="color:${getTempColor(c.adjustedTemp)}">${formatTempText(c.adjustedTemp, 1)}</span>
          </div>
          <div class="rank-track"><div class="rank-fill" style="width:${Math.max(4, Math.min(100, c.adjustedTemp ?? 0))}%; background:${getTempColor(c.adjustedTemp)};"></div></div>
          <div class="rank-bar-sub">원평균 ${formatTempText(c.rawTemp, 1)} → 보정 ${formatTempText(c.adjustedTemp, 1)} (표본 ${c.votes}명)${c.topReasonLabel ? ` · 1위 '${c.topReasonLabel}'` : ''}</div>
        </button>`,
      )
      .join('');
    els.hotTop5List.querySelectorAll('.rank-bar-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        handlers.onRankClick(btn.getAttribute('data-rank-id'));
      });
    });
  }
}

export function openCityDetailSheet(els, vm, cityId, handlers) {
  const c = vm.allRegions.find((x) => x.id === cityId);
  if (!c) return;
  els.sheetCityTitle.textContent = `${c.name} · ${c.sido}`;
  els.sheetCityBadges.innerHTML = [
    c.isFallback ? `<span class="fallback-banner">집계 중 · 시·도 평균 반영</span>` : '',
    c.isSpike ? `<span class="badge-spike">급상승 스파이크 · 완충 적용</span>` : '',
  ].join('');

  const bayesDisplay = c.adjustedTemp !== null ? formatTempText(c.adjustedTemp, 1) : '집계 중';
  const rawDisplay = c.rawTemp !== null ? formatTempText(c.rawTemp, 1) : '--℃';
  const parentDisplay = c.parentAvg !== null ? formatTempText(c.parentAvg, 1) : '--℃';
  els.sheetCityStats.innerHTML = `
    <div class="detail-stat"><small>베이지안 보정 온도</small><strong style="color:${getTempColor(c.displayTemp)}">${bayesDisplay}</strong></div>
    <div class="detail-stat"><small>원평균 온도</small><strong>${rawDisplay}</strong></div>
    <div class="detail-stat"><small>참여 표본수</small><strong>${c.votes.toLocaleString()}명</strong></div>
    <div class="detail-stat"><small>${c.sido} 평균</small><strong>${parentDisplay}</strong></div>
  `;

  const reasonTitle = c.topReasonLabel ? `1순위 이유 태그: ${c.topReasonLabel}` : '1순위 이유 태그: 집계 중';
  let formulaNote;
  if (c.isFallback) {
    formulaNote =
      c.parentAvg !== null
        ? `표본이 5명 미만이라 상위 시·도(${c.sido}) 평균 ${parentDisplay}를 참고 반영했어요.`
        : '표본이 5명 미만이고 상위 시·도 평균도 아직 집계 중이에요.';
  } else if (isValidTemp(c.rawTemp) && isValidTemp(vm.avgTemp) && isValidTemp(c.adjustedTemp)) {
    const effNote = c.isSpike ? ' · 급상승 완충 가중치 적용' : '';
    formulaNote = `표본 보정 공식: (${c.votes}/(${c.votes}+${BAYES_M})) × ${c.rawTemp.toFixed(1)} + (${BAYES_M}/(${c.votes}+${BAYES_M})) × ${vm.avgTemp.toFixed(1)} ≈ ${c.adjustedTemp.toFixed(1)}℃${effNote}`;
  } else {
    formulaNote = '아직 충분한 비교 데이터가 모이지 않았어요.';
  }

  els.sheetCityNote.innerHTML = `<strong>${reasonTitle}</strong><span>${formulaNote}</span>`;
  els.btnSetSheetCityAsMine.onclick = () => {
    els.citySheet.classList.remove('open');
    handlers.onRequestSelectRegion(c.id, false);
  };
  els.citySheet.classList.add('open');
}
