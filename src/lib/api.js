import {
  formatKstMeta,
  getMoodButton,
  getMoodButtons,
  getMoodLabel,
  getReasonLabel,
  MOOD_KEYS,
  MOOD_TEMPS,
  SCENARIOS,
} from '../data/copyByTime.js';
import {
  ALL_REGIONS,
  CITIES_NATIONAL,
  formatRegionDisplay,
  getRegionById,
  SEOUL_DISTRICTS,
} from '../data/regions.js';
import {
  bayesAdjust,
  BAYES_M,
  formatTempText,
  isValidTemp,
  MIN_SAMPLE,
} from './bayesian.js';

export const ERROR_MESSAGES = {
  REGION_COOLDOWN: '동네는 하루에 2번까지만 바꿀 수 있어요.',
  INVALID_INPUT: '입력값을 확인해 주세요.',
  RATE_LIMITED: '요청이 많아요. 잠시 후 다시 시도해 주세요.',
  FORBIDDEN: '허용되지 않은 요청이에요.',
  NOT_FOUND: '요청한 경로를 찾을 수 없어요.',
  METHOD_NOT_ALLOWED: '지원하지 않는 요청 방식이에요.',
  CONFIG_ERROR: '서버 주소 설정을 확인해 주세요.',
  INTERNAL_ERROR: '서버 처리 중 오류가 발생했어요.',
  NETWORK_ERROR: '네트워크 연결을 확인해 주세요.',
};

export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message || ERROR_MESSAGES[code] || ERROR_MESSAGES.INTERNAL_ERROR);
    this.name = 'ApiError';
    this.code = code || 'INTERNAL_ERROR';
    this.status = status;
  }
}

export function getApiBaseUrl() {
  const raw = import.meta.env.VITE_API_BASE_URL || '';
  return String(raw).trim().replace(/\/+$/, '');
}

export function isLiveApiEnabled() {
  return Boolean(getApiBaseUrl());
}

async function requestJson(path, options = {}) {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError('CONFIG_ERROR', ERROR_MESSAGES.CONFIG_ERROR, 0);
  }
  let res;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', ERROR_MESSAGES.NETWORK_ERROR, 0);
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const code = payload?.error || (res.status === 429 ? 'RATE_LIMITED' : res.status === 403 ? 'FORBIDDEN' : res.status === 404 ? 'NOT_FOUND' : res.status === 405 ? 'METHOD_NOT_ALLOWED' : res.status === 400 ? 'INVALID_INPUT' : 'INTERNAL_ERROR');
    const message = payload?.message || ERROR_MESSAGES[code] || ERROR_MESSAGES.INTERNAL_ERROR;
    throw new ApiError(code, message, res.status);
  }

  if (!payload || typeof payload !== 'object') {
    throw new ApiError('INTERNAL_ERROR', ERROR_MESSAGES.INTERNAL_ERROR, res.status);
  }
  return payload;
}

export async function fetchState() {
  return requestJson('/api/state', { method: 'GET' });
}

export async function submitVote({ anonToken, mood, regionCode, locationVerified, reasonTag = null }) {
  return requestJson('/api/vote', {
    method: 'POST',
    body: JSON.stringify({
      anonToken,
      mood,
      regionCode,
      locationVerified: Boolean(locationVerified),
      reasonTag: reasonTag ?? null,
    }),
  });
}

export async function submitReason({ anonToken, voteId, reasonTag }) {
  return requestJson('/api/reason', {
    method: 'POST',
    body: JSON.stringify({
      anonToken,
      voteId,
      reasonTag,
    }),
  });
}

export function createEmptyApiState(nowMs = Date.now(), windowHours = 3) {
  const kstHour = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(11, 13) + '시';
  const provinces = {};
  for (const r of ALL_REGIONS) {
    if (!provinces[r.sido]) provinces[r.sido] = { avgTemp: null, votes: 0 };
  }
  return {
    updatedAt: new Date(nowMs + 9 * 3600000).toISOString().replace('Z', '+09:00'),
    windowHours,
    national: {
      totalVotes: 0,
      avgTemp: null,
      delta1h: null,
      verifiedRatio: 0,
      moodCounts: { ok: 0, hold: 0, home: 0, burn: 0 },
      topReason: null,
    },
    sparkline: Array.from({ length: 6 }, (_, i) => ({
      hourLabel: kstHour(nowMs - (5 - i) * 3600000),
      avgTemp: null,
      votes: 0,
    })),
    provinces,
    regions: ALL_REGIONS.map((r) => ({
      code: r.id,
      province: r.sido,
      votes: 0,
      rawTemp: null,
      adjustedTemp: null,
      isFallback: true,
      isSpike: false,
      topReason: null,
    })),
    hottestRegion: null,
    ticker: [],
    suggestedRegionCode: null,
  };
}

function round1(val) {
  return isValidTemp(val) ? Number(Number(val).toFixed(1)) : null;
}

/**
 * POST /api/vote 응답 대기 전 낙관적 업데이트 (실패 시 원본 스냅샷으로 롤백)
 */
export function applyOptimisticVote(
  baseState,
  { mood, prevMood = null, regionCode, prevRegionCode = null, isReplace = false, reasonTag = null },
) {
  const next = JSON.parse(JSON.stringify(baseState || createEmptyApiState()));
  const nat = next.national;
  const moodTemp = MOOD_TEMPS[mood];
  if (!Object.hasOwn(MOOD_TEMPS, mood)) return next;

  const oldTotal = Number(nat.totalVotes) || 0;
  const oldAvg = isValidTemp(nat.avgTemp) ? Number(nat.avgTemp) : 0;
  const oldSum = oldTotal > 0 ? oldAvg * oldTotal : 0;

  if (!nat.moodCounts) nat.moodCounts = { ok: 0, hold: 0, home: 0, burn: 0 };

  if (isReplace && prevMood && Object.hasOwn(MOOD_TEMPS, prevMood) && oldTotal > 0) {
    nat.moodCounts[prevMood] = Math.max(0, (Number(nat.moodCounts[prevMood]) || 0) - 1);
    nat.moodCounts[mood] = (Number(nat.moodCounts[mood]) || 0) + 1;
    const newSum = Math.max(0, oldSum - MOOD_TEMPS[prevMood] + moodTemp);
    nat.avgTemp = round1(newSum / oldTotal);
  } else {
    nat.totalVotes = oldTotal + 1;
    nat.moodCounts[mood] = (Number(nat.moodCounts[mood]) || 0) + 1;
    nat.avgTemp = round1((oldSum + moodTemp) / nat.totalVotes);
  }

  if (reasonTag && !nat.topReason) {
    nat.topReason = reasonTag;
  }

  // 지역 카운트/온도 낙관적 갱신
  const regionMeta = getRegionById(regionCode);
  if (regionMeta && Array.isArray(next.regions)) {
    if (isReplace && prevRegionCode && prevRegionCode !== regionCode && prevMood && Object.hasOwn(MOOD_TEMPS, prevMood)) {
      const prevEntry = next.regions.find((r) => r.code === prevRegionCode);
      if (prevEntry && prevEntry.votes > 0) {
        const pSum = (isValidTemp(prevEntry.rawTemp) ? prevEntry.rawTemp : MOOD_TEMPS[prevMood]) * prevEntry.votes;
        prevEntry.votes = Math.max(0, prevEntry.votes - 1);
        prevEntry.rawTemp = prevEntry.votes > 0 ? round1(Math.max(0, pSum - MOOD_TEMPS[prevMood]) / prevEntry.votes) : null;
        prevEntry.isFallback = prevEntry.votes < MIN_SAMPLE;
      }
    }

    let entry = next.regions.find((r) => r.code === regionCode);
    if (!entry) {
      entry = {
        code: regionCode,
        province: regionMeta.sido,
        votes: 0,
        rawTemp: null,
        adjustedTemp: null,
        isFallback: true,
        isSpike: false,
        topReason: null,
      };
      next.regions.push(entry);
    }

    const sameRegionReplace = isReplace && prevRegionCode === regionCode && prevMood && Object.hasOwn(MOOD_TEMPS, prevMood) && entry.votes > 0;
    const prevVotes = Number(entry.votes) || 0;
    const prevRaw = isValidTemp(entry.rawTemp) ? Number(entry.rawTemp) : 0;
    const prevRegSum = prevVotes > 0 ? prevRaw * prevVotes : 0;

    if (sameRegionReplace) {
      entry.rawTemp = round1(Math.max(0, prevRegSum - MOOD_TEMPS[prevMood] + moodTemp) / prevVotes);
    } else {
      entry.votes = prevVotes + 1;
      entry.rawTemp = round1((prevRegSum + moodTemp) / entry.votes);
    }
    entry.isFallback = entry.votes < MIN_SAMPLE;
    if (reasonTag && !entry.topReason) entry.topReason = reasonTag;

    const parentTemp = next.provinces?.[regionMeta.sido]?.avgTemp ?? nat.avgTemp;
    entry.adjustedTemp = entry.isFallback
      ? round1(parentTemp)
      : round1(bayesAdjust(entry.votes, entry.rawTemp, nat.avgTemp, BAYES_M));

    if (!next.provinces) next.provinces = {};
    const prov = next.provinces[regionMeta.sido] ?? { avgTemp: null, votes: 0 };
    const pVotes = Number(prov.votes) || 0;
    const pAvg = isValidTemp(prov.avgTemp) ? Number(prov.avgTemp) : 0;
    if (!sameRegionReplace) {
      prov.votes = pVotes + 1;
      prov.avgTemp = round1((pAvg * pVotes + moodTemp) / prov.votes);
    } else if (pVotes > 0) {
      prov.avgTemp = round1(Math.max(0, pAvg * pVotes - MOOD_TEMPS[prevMood] + moodTemp) / pVotes);
    }
    next.provinces[regionMeta.sido] = prov;
  }

  // 티커 상단에 내 투표 즉시 반영 (실제 응답/다음 폴링에서 서버 티커로 동기화됨)
  if (!Array.isArray(next.ticker)) next.ticker = [];
  next.ticker = [
    {
      regionCode: regionMeta ? regionCode : 'seoul',
      mood,
      createdAt: new Date(Date.now() + 9 * 3600000).toISOString().replace('Z', '+09:00'),
    },
    ...next.ticker,
  ].slice(0, 10);

  return next;
}

/**
 * POST /api/vote 응답의 stateSummary는 전체 상태가 아니라 national 집계 객체다.
 */
export function mergeVoteSummary(apiState, stateSummary) {
  if (!stateSummary || typeof stateSummary !== 'object') return apiState;
  return {
    ...apiState,
    national: {
      ...apiState.national,
      ...stateSummary,
      moodCounts: {
        ok: Number(stateSummary.moodCounts?.ok) || 0,
        hold: Number(stateSummary.moodCounts?.hold) || 0,
        home: Number(stateSummary.moodCounts?.home) || 0,
        burn: Number(stateSummary.moodCounts?.burn) || 0,
      },
    },
  };
}

function formatRelativeTime(createdAtIso, nowMs) {
  const ts = Date.parse(createdAtIso);
  if (!Number.isFinite(ts)) return '방금';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return '방금';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour}시간 전`;
}

/**
 * worker/ GET /api/state 응답을 모든 컴포넌트가 안전하게 쓰는 ViewModel로 정규화
 */
export function buildViewModel(apiState, options = {}) {
  const state = apiState || createEmptyApiState();
  const scenarioId = options.scenarioId || 'sat_pm';
  const buttonMode = options.buttonMode === 3 ? 3 : 4;
  const isSimulation = Boolean(options.isSimulation);
  const sc = SCENARIOS[scenarioId] || SCENARIOS.sat_pm;
  const kstMeta = formatKstMeta(state.updatedAt);
  const dateTag = options.dateTagOverride || (isSimulation ? sc.dateTag : kstMeta.dateTag);
  const timeOnly = options.timeOnlyOverride || (isSimulation ? sc.timeOnly : kstMeta.timeOnly);

  const nat = state.national || {};
  const totalVotes = Number(nat.totalVotes) || 0;
  const avgTemp = isValidTemp(nat.avgTemp) ? Number(nat.avgTemp) : null;
  const delta1h = isValidTemp(nat.delta1h) ? Number(nat.delta1h) : null;
  const verifiedRatio = isValidTemp(nat.verifiedRatio) ? Number(nat.verifiedRatio) : 0;
  const topReasonCode = nat.topReason || null;
  const topReasonLabel = getReasonLabel(topReasonCode);

  const rawMoodCounts = {
    ok: Number(nat.moodCounts?.ok) || 0,
    hold: Number(nat.moodCounts?.hold) || 0,
    home: Number(nat.moodCounts?.home) || 0,
    burn: Number(nat.moodCounts?.burn) || 0,
  };

  const btns = getMoodButtons(scenarioId, buttonMode);
  const counts = btns.map((b) => {
    if (buttonMode === 3 && b.id === 'hold') {
      return rawMoodCounts.hold + rawMoodCounts.home;
    }
    return rawMoodCounts[b.id] || 0;
  });
  const countSum = counts.reduce((a, b) => a + b, 0);

  let topBtn = null;
  let topPct = null;
  if (countSum > 0) {
    let topIdx = 0;
    counts.forEach((c, i) => {
      if (c > counts[topIdx]) topIdx = i;
    });
    topBtn = btns[topIdx];
    topPct = Math.round((counts[topIdx] / countSum) * 100);
  }

  const provinces = state.provinces || {};
  const byCode = new Map((Array.isArray(state.regions) ? state.regions : []).map((r) => [r.code, r]));

  const enrichRegion = (meta) => {
    const r = byCode.get(meta.id);
    const votes = Number(r?.votes) || 0;
    const rawTemp = isValidTemp(r?.rawTemp) ? Number(r.rawTemp) : null;
    const adjustedTemp = isValidTemp(r?.adjustedTemp) ? Number(r.adjustedTemp) : null;
    const isFallback = r ? Boolean(r.isFallback) : votes < MIN_SAMPLE;
    const isSpike = Boolean(r?.isSpike);
    const provInfo = provinces[meta.sido];
    const parentAvg = isValidTemp(provInfo?.avgTemp) ? Number(provInfo.avgTemp) : null;
    const displayTemp = adjustedTemp ?? (isFallback ? (parentAvg ?? avgTemp) : rawTemp);
    const topReason = r?.topReason || null;
    return {
      ...meta,
      votes,
      rawTemp,
      adjustedTemp,
      displayTemp: isValidTemp(displayTemp) ? Number(displayTemp) : null,
      parentAvg,
      isFallback,
      isSpike,
      topReasonCode: topReason,
      topReasonLabel: getReasonLabel(topReason),
    };
  };

  const natCities = CITIES_NATIONAL.map(enrichRegion);
  const seoDistricts = SEOUL_DISTRICTS.map(enrichRegion);
  const allEnriched = [...natCities, ...seoDistricts];

  // 베이지안 TOP 5 (5명 이상 집계 완료 지역 기준, 전국+서울 25구 중 중복 없이 전국 기준 우선)
  const hotTop5 = natCities
    .filter((c) => !c.isFallback && c.adjustedTemp !== null)
    .sort((a, b) => b.adjustedTemp - a.adjustedTemp || b.votes - a.votes)
    .slice(0, 5);

  let hottestRegion = null;
  if (state.hottestRegion && state.hottestRegion.code) {
    const hMeta = getRegionById(state.hottestRegion.code);
    const hEnriched = allEnriched.find((r) => r.id === state.hottestRegion.code);
    if (hMeta && isValidTemp(state.hottestRegion.adjustedTemp)) {
      hottestRegion = {
        ...(hEnriched || hMeta),
        adjustedTemp: Number(state.hottestRegion.adjustedTemp),
        displayTemp: Number(state.hottestRegion.adjustedTemp),
        votes: Number(state.hottestRegion.votes) || hEnriched?.votes || 0,
        topReasonCode: state.hottestRegion.topReason || null,
        topReasonLabel: getReasonLabel(state.hottestRegion.topReason),
      };
    }
  } else if (hotTop5.length > 0) {
    hottestRegion = hotTop5[0];
  }

  const spikedRegions = allEnriched.filter((r) => r.isSpike);

  const sparkline = Array.isArray(state.sparkline) && state.sparkline.length > 0
    ? state.sparkline.map((pt, i) => ({
        hourLabel: pt?.hourLabel || `${i + 1}h`,
        avgTemp: isValidTemp(pt?.avgTemp) ? Number(pt.avgTemp) : null,
        votes: Number(pt?.votes) || 0,
      }))
    : Array.from({ length: 6 }, (_, i) => ({ hourLabel: `${i - 5}h`, avgTemp: null, votes: 0 }));

  const nowMs = Date.parse(state.updatedAt) || Date.now();
  const tickerItems = Array.isArray(state.ticker)
    ? state.ticker
        .filter((t) => t && t.regionCode && t.mood)
        .map((t) => {
          const reg = getRegionById(t.regionCode);
          const locName = reg ? reg.short : t.regionCode;
          const moodLabel = getMoodLabel(t.mood, scenarioId);
          const rel = formatRelativeTime(t.createdAt, nowMs);
          return `${rel} · ${locName}에서 '${moodLabel}'`;
        })
    : [];

  const suggestedRegion = getRegionById(state.suggestedRegionCode);

  const oneLiner =
    options.oneLinerOverride ||
    (totalVotes === 0
      ? '아직 최근 투표가 없어요. 첫 온도를 남겨 전국 온도계를 켜보세요.'
      : sc.oneLiner);

  return {
    updatedAt: state.updatedAt,
    windowHours: Number(state.windowHours) || 3,
    isSimulation,
    scenario: sc,
    scenarioId: sc.id,
    buttonMode,
    dateTag,
    timeOnly,
    oneLiner,
    totalVotes,
    avgTemp,
    delta1h,
    verifiedRatio,
    verifiedPct: Math.round(verifiedRatio * 100),
    topReasonCode,
    topReasonLabel,
    btns,
    counts,
    countSum,
    topBtn,
    topPct,
    moodCounts: rawMoodCounts,
    sparkline,
    provinces,
    natCities,
    seoDistricts,
    allRegions: allEnriched,
    hotTop5,
    hottestRegion,
    spikedRegions,
    tickerItems,
    suggestedRegion,
    suggestedRegionCode: suggestedRegion ? suggestedRegion.id : null,
    getMoodBtn: (moodId) => getMoodButton(moodId, sc.id, buttonMode),
  };
}

export function buildShareSummaryText(vm, userState) {
  const tempText = formatTempText(vm.avgTemp, 0);
  if (vm.totalVotes === 0 || vm.avgTemp === null) {
    return `${vm.dateTag} 전국 현타 온도 ${tempText} · 아직 집계 중이에요. 지금 내 기분 온도를 남겨보세요!`;
  }
  const topPart = vm.topBtn
    ? `${vm.totalVotes.toLocaleString()}명 중 ${vm.topPct}%가 '${vm.topBtn.label}'`
    : `${vm.totalVotes.toLocaleString()}명 참여`;
  const hotPart = vm.hottestRegion
    ? ` / 최고 ${vm.hottestRegion.name} ${formatTempText(vm.hottestRegion.adjustedTemp, 1)}(보정)`
    : '';
  const reasonPart = vm.topReasonLabel ? ` · 1위 이유 ${vm.topReasonLabel}` : '';
  const myReg = userState?.myRegionId ? getRegionById(userState.myRegionId) : null;
  const myPart = myReg ? ` · 내 동네 ${formatRegionDisplay(myReg)}` : '';
  return `${vm.dateTag} 전국 현타 온도 ${tempText} · ${topPart}${hotPart}${reasonPart}${myPart}`;
}
