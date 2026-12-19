import { REASON_TAGS } from '../data/copyByTime.js';
import { lineToPath } from '../data/mapGeometry.js';
import {
  formatTempNumber,
  getTempColor,
  getTempStatus,
  isValidTemp,
  NEUTRAL_COLOR,
} from '../lib/bayesian.js';

let gaugeRaf = null;

function updateMiniThermo(els, temp, labelText) {
  const hasTemp = isValidTemp(temp);
  const color = hasTemp ? getTempColor(temp) : NEUTRAL_COLOR;
  const clamped = hasTemp ? Math.max(8, Math.min(100, Number(temp))) : 8;

  if (els.miniThermoFill) {
    els.miniThermoFill.style.width = `${clamped}%`;
    els.miniThermoFill.style.background = color;
  }
  if (els.miniThermoStem) {
    els.miniThermoStem.setAttribute('fill', color);
    const stemY = 30 - (clamped / 100) * 24;
    els.miniThermoStem.setAttribute('y', stemY.toFixed(1));
    els.miniThermoStem.setAttribute('height', (33 - stemY).toFixed(1));
  }
  if (els.miniThermoBulb) {
    els.miniThermoBulb.setAttribute('fill', color);
  }
  if (els.miniThermoValue) {
    els.miniThermoValue.textContent = hasTemp ? `${Math.round(Number(temp))}℃` : '--℃';
    els.miniThermoValue.style.color = color;
  }
  if (labelText && els.miniThermoLabel) {
    els.miniThermoLabel.textContent = labelText;
  }
}

export function renderVotePanel(els, vm, userState, handlers) {
  els.voteLiveCount.textContent =
    vm.totalVotes > 0
      ? `최근 ${vm.windowHours}시간 ${vm.totalVotes.toLocaleString()}명 참여`
      : `최근 ${vm.windowHours}시간 집계 시작 대기 중`;
  els.voteDateTag.textContent = vm.dateTag;
  els.voteHeadline.textContent = vm.scenario.headline;

  if (els.voteDisclaimer) {
    els.voteDisclaimer.textContent =
      import.meta.env.DEV && vm.isSimulation
        ? '개발 시뮬레이션 데이터 · 원본 IP·GPS 미저장'
        : '실시간 익명 집계 · 원본 IP·GPS 미저장';
  }

  const container = els.voteButtonsContainer;
  container.className = vm.buttonMode === 4 ? 'vote-buttons-4' : 'vote-buttons-3';
  container.innerHTML = '';

  vm.btns.forEach((btn) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'vote-card' + (userState.selectedVoteId === btn.id ? ' selected' : '');
    el.style.setProperty('--btn-color', btn.color);

    if (vm.buttonMode === 4) {
      el.innerHTML = `
        <span class="vote-emoji">${btn.emoji}</span>
        <span class="vote-label">${btn.label}</span>
        <span class="vote-sub-hint">${btn.sub}</span>
        <span class="vote-temp-pill" style="color:${btn.color}">${btn.temp}℃</span>
      `;
    } else {
      el.innerHTML = `
        <div class="vote-card-left">
          <span class="vote-emoji">${btn.emoji}</span>
          <div>
            <div class="vote-label">${btn.label}</div>
            <div class="vote-sub-hint">${btn.sub}</div>
          </div>
        </div>
        <span class="vote-temp-pill" style="color:${btn.color}">${btn.temp}℃</span>
      `;
    }

    el.addEventListener('mouseenter', () => {
      updateMiniThermo(els, btn.temp, `'${btn.label}' 선택 시 체감`);
    });
    el.addEventListener('focus', () => {
      updateMiniThermo(els, btn.temp, `'${btn.label}' 선택 시 체감`);
    });
    el.addEventListener('click', () => {
      handlers.onVote(btn.id);
    });
    container.appendChild(el);
  });

  const defaultLabel =
    vm.avgTemp !== null
      ? '버튼에 손을 올리면 온도가 반응해요'
      : '첫 번째 온도를 눌러 집계를 시작해요';
  updateMiniThermo(els, vm.avgTemp, defaultLabel);
}

function animateGaugeTemp(els, targetTemp) {
  cancelAnimationFrame(gaugeRaf);
  const totalLen = 301.6;
  const start = performance.now();
  const duration = 500;

  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const current = Math.round(targetTemp * eased);
    els.gaugeTempValue.textContent = String(current);
    els.gaugeNumberWrap.style.color = getTempColor(current);
    els.gaugeActiveArc.style.strokeDashoffset = (totalLen * (1 - current / 100)).toFixed(2);
    if (p < 1) {
      gaugeRaf = requestAnimationFrame(step);
    } else {
      els.gaugeTempValue.textContent = String(Math.round(targetTemp));
      els.gaugeNumberWrap.style.color = getTempColor(targetTemp);
      els.gaugeActiveArc.style.strokeDashoffset = (totalLen * (1 - targetTemp / 100)).toFixed(2);
    }
  };
  gaugeRaf = requestAnimationFrame(step);
}

function renderSparkline(els, sparkline, delta1h) {
  const svg = els.sparklineSvg;
  const W = 300;
  const H = 58;
  const padX = 16;
  const padY = 12;

  const list = Array.isArray(sparkline) && sparkline.length > 0 ? sparkline : [];
  const denom = Math.max(1, list.length - 1);
  const validEntries = list
    .map((pt, i) => ({ i, v: pt.avgTemp, hourLabel: pt.hourLabel }))
    .filter((pt) => isValidTemp(pt.v));

  const xOf = (i) => padX + (i / denom) * (W - padX * 2);

  if (validEntries.length === 0) {
    svg.innerHTML = `
      <line x1="${padX}" y1="${(H - 18) / 2 + 4}" x2="${W - padX}" y2="${(H - 18) / 2 + 4}" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="4 4"/>
      <text x="${W / 2}" y="${(H - 18) / 2 - 2}" font-size="9.5" fill="#8B95A1" font-weight="600" text-anchor="middle">아직 시간대별 집계 데이터가 없어요</text>
      ${list
        .map(
          (pt, i) =>
            `<text x="${xOf(i).toFixed(1)}" y="${H - 1}" font-size="8.5" fill="#8B95A1" font-weight="600" text-anchor="middle">${i === list.length - 1 ? '지금' : pt.hourLabel || ''}</text>`,
        )
        .join('')}
    `;
  } else {
    const vals = validEntries.map((p) => p.v);
    const minV = Math.min(...vals) - 4;
    const maxV = Math.max(...vals) + 4;
    const span = Math.max(1, maxV - minV);
    const pts = validEntries.map((p) => [
      xOf(p.i),
      padY + (1 - (p.v - minV) / span) * (H - padY * 2 - 6),
    ]);
    const latestTemp = validEntries[validEntries.length - 1].v;
    const strokeColor = getTempColor(latestTemp);
    const lineD = pts.length >= 2 ? lineToPath(pts) : '';
    const areaD =
      pts.length >= 2
        ? `${lineD} L${pts[pts.length - 1][0].toFixed(1)},${H - 10} L${pts[0][0].toFixed(1)},${H - 10} Z`
        : '';

    svg.innerHTML = `
      <defs>
        <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${pts.length === 1 ? `<line x1="${padX}" y1="${pts[0][1].toFixed(1)}" x2="${W - padX}" y2="${pts[0][1].toFixed(1)}" stroke="#CBD5E1" stroke-width="1.5" stroke-dasharray="3 3"/>` : ''}
      ${areaD ? `<path d="${areaD}" fill="url(#sparkGrad)"/>` : ''}
      ${lineD ? `<path d="${lineD}" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${pts
        .map(
          (p, idx) => `
          <circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${idx === pts.length - 1 ? 4.2 : 2.5}" fill="${idx === pts.length - 1 ? strokeColor : '#FFFFFF'}" stroke="${strokeColor}" stroke-width="1.8"/>
        `,
        )
        .join('')}
      ${list
        .map(
          (pt, i) =>
            `<text x="${xOf(i).toFixed(1)}" y="${H - 1}" font-size="8.5" fill="#8B95A1" font-weight="600" text-anchor="middle">${i === list.length - 1 ? '지금' : pt.hourLabel || ''}</text>`,
        )
        .join('')}
    `;
  }

  const dEl = els.sparklineDelta;
  if (!isValidTemp(delta1h)) {
    dEl.textContent = '1시간 전 대비 집계 중';
    dEl.style.background = '#EDF0F4';
    dEl.style.color = '#8B95A1';
    return;
  }
  const dVal = Number(delta1h);
  const sign = dVal > 0 ? '+' : '';
  const formatted = Number.isInteger(dVal) ? String(dVal) : dVal.toFixed(1);
  dEl.textContent = `1시간 전 대비 ${sign}${formatted}℃`;
  dEl.style.background = dVal > 0 ? '#FFF0F1' : dVal < 0 ? '#E8F3FF' : '#EDF0F4';
  dEl.style.color = dVal > 0 ? '#E11D48' : dVal < 0 ? '#1B64DA' : '#4E5968';
}

export function renderHeroResult(els, vm, userState, handlers, withAnim = true) {
  if (els.heroDataBadge) {
    els.heroDataBadge.textContent =
      import.meta.env.DEV && vm.isSimulation
        ? '개발 시뮬레이션 데이터'
        : `최근 ${vm.windowHours}시간 실시간 집계`;
  }

  const st = getTempStatus(vm.avgTemp);
  els.resultStatusBadge.textContent = st.label;
  els.resultStatusBadge.style.background = st.bg;
  els.resultStatusBadge.style.color = st.color;

  if (vm.avgTemp === null) {
    cancelAnimationFrame(gaugeRaf);
    els.gaugeTempValue.textContent = '--';
    els.gaugeNumberWrap.style.color = NEUTRAL_COLOR;
    els.gaugeActiveArc.style.strokeDashoffset = '301.6';
  } else if (withAnim) {
    animateGaugeTemp(els, vm.avgTemp);
  } else {
    cancelAnimationFrame(gaugeRaf);
    els.gaugeTempValue.textContent = formatTempNumber(vm.avgTemp, 0);
    els.gaugeNumberWrap.style.color = getTempColor(vm.avgTemp);
    els.gaugeActiveArc.style.strokeDashoffset = (301.6 * (1 - vm.avgTemp / 100)).toFixed(2);
  }

  if (vm.totalVotes > 0 && vm.topBtn) {
    els.heroSummary.textContent = `${vm.totalVotes.toLocaleString()}명 중 ${vm.topPct}%가 '${vm.topBtn.label}'`;
  } else {
    els.heroSummary.textContent = '아직 집계 중이에요';
  }

  const sourceLabel = vm.isSimulation ? '시뮬레이션' : '참여';
  els.heroMetaLine.textContent = `최근 ${vm.windowHours}시간 · ${sourceLabel} ${vm.totalVotes.toLocaleString()}명 · ${vm.timeOnly} 기준`;
  els.heroOneLiner.textContent = vm.oneLiner;

  const myBtn = userState.selectedVoteId ? vm.getMoodBtn(userState.selectedVoteId) : null;
  if (myBtn) {
    els.myVoteChip.textContent = `${myBtn.emoji} 나는 [${myBtn.label}] 찍음`;
  } else {
    els.myVoteChip.textContent = '아직 내 기분을 안 찍었어요';
  }
  els.myVerifiedBadge.style.display = userState.isLocationVerified ? 'inline-flex' : 'none';
  els.btnReVote.textContent = myBtn ? '기분 바꾸기' : '내 기분 찍기';

  renderSparkline(els, vm.sparkline, vm.delta1h);

  // 선택형 이유 태그 4종
  els.reasonTagBox.style.display = handlers.isReasonSkipped() ? 'none' : 'block';
  els.reasonChips.innerHTML = REASON_TAGS.map(
    (t) =>
      `<button type="button" class="reason-chip ${userState.selectedReasonId === t.id ? 'active' : ''}" data-reason="${t.id}">${t.label}</button>`,
  ).join('');
  els.reasonChips.querySelectorAll('.reason-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      handlers.onSelectReason(chip.getAttribute('data-reason'));
    });
  });

  // 누적 바 & 범례
  els.stackedLegend.className = 'stacked-legend' + (vm.buttonMode === 3 ? ' three' : '');
  els.stackedBar.innerHTML = '';
  els.stackedLegend.innerHTML = '';
  vm.btns.forEach((b, i) => {
    const pct = vm.countSum > 0 ? Math.round((vm.counts[i] / vm.countSum) * 100) : 0;
    els.stackedBar.innerHTML += `<div class="stacked-seg" style="width:${pct}%; background:${b.color};"></div>`;
    els.stackedLegend.innerHTML += `<div class="legend-item"><span class="legend-dot" style="background:${b.color};"></span><span class="legend-name">${b.label}</span><span class="legend-pct">${pct}%</span></div>`;
  });
}
