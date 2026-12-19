// DEV 전용 시뮬레이션 데이터 — 프로덕션 빌드(import.meta.env.PROD)에서 완전히 제외된다.
import { MOOD_TEMPS, REASON_TAGS, SCENARIOS } from '../data/copyByTime.js';
import { ALL_REGIONS, CITIES_NATIONAL, SEOUL_DISTRICTS } from '../data/regions.js';
import { createEmptyApiState } from '../lib/api.js';
import { bayesAdjust, BAYES_M, MIN_SAMPLE } from '../lib/bayesian.js';

const SIM_CITY_BASE = {
  seoul: [840, 8], incheon: [290, 4], suwon: [240, 9], seongnam: [218, 18],
  goyang: [160, 3], yongin: [145, 6], hwaseong: [132, 7], bucheon: [120, 10],
  anyang: [95, 8], ansan: [88, 5], pyeongtaek: [72, 1], namyangju: [84, -4],
  uijeongbu: [64, 2], paju: [54, -6], gimpo: [68, 3], siheung: [62, 4],
  hanam: [56, 5], gapyeong: [28, -22], pocheon: [18, -12], yangpyeong: [22, -18],
  icheon: [31, -3], yeoju: [19, -11], chuncheon: [65, -9], wonju: [58, -5],
  gangneung: [52, -16], sokcho: [34, -19], donghae: [16, -10], samcheok: [12, -14],
  taebaek: [3, 34], hongcheon: [14, -12], cheongju: [112, 2], chungju: [36, -6],
  jecheon: [21, -11], daejeon: [196, 1], sejong: [58, 4], cheonan: [96, 5],
  asan: [48, 2], seosan: [26, -4], dangjin: [24, -3], gongju: [18, -8],
  boryeong: [19, -12], nonsan: [14, -5], buyeo: [2, 38], jeonju: [94, -2],
  iksan: [38, -4], gunsan: [42, -7], jeongeup: [18, -9], namwon: [14, -11],
  muju: [2, -18], gwangju: [178, 3], mokpo: [34, -6], yeosu: [46, -12],
  suncheon: [39, -5], gwangyang: [25, -1], naju: [24, -4], haenam: [3, -17],
  daegu: [268, 11], pohang: [78, 2], gyeongju: [44, -10], gumi: [64, 6],
  andong: [32, -8], gimcheon: [22, -3], gyeongsan: [38, 7], yeongju: [16, -11],
  sangju: [14, -9], mungyeong: [11, -13], yeongdeok: [2, -16], busan: [356, 7],
  ulsan: [124, 5], changwon: [118, 4], gimhae: [72, 6], jinju: [48, -3],
  yangsan: [44, 3], geoje: [36, -8], tongyeong: [22, -11], miryang: [18, -2],
  sacheon: [15, -6], geochang: [4, -12], jeju_city: [82, -17], seogwipo: [38, -23],
  s_jongno: [42, 6], s_jung: [51, 12], s_yongsan: [44, 4], s_seongdong: [38, 7],
  s_gwangjin: [35, 2], s_ddm: [29, 5], s_jungnang: [21, -1], s_seongbuk: [31, 1],
  s_gangbuk: [16, -5], s_dobong: [4, -8], s_nowon: [27, -2], s_eunpyeong: [36, -3],
  s_sdm: [33, 4], s_mapo: [58, 9], s_yangcheon: [24, 3], s_gangseo: [46, 6],
  s_guro: [34, 11], s_geumcheon: [22, 13], s_ydp: [62, 14], s_dongjak: [28, 5],
  s_gwanak: [39, 8], s_seocho: [54, 10], s_gangnam: [96, 17], s_songpa: [61, 7],
  s_gangdong: [26, 2],
};

const SIM_SCENARIO_META = {
  sat_pm: { baseTotal: 4128, dist4: [0.16, 0.28, 0.41, 0.15], trend: [51, 53, 55, 57, 56, 60] },
  mon_am: { baseTotal: 6842, dist4: [0.07, 0.24, 0.44, 0.25], trend: [42, 48, 56, 63, 66, 72] },
  wed_pm: { baseTotal: 5291, dist4: [0.11, 0.26, 0.47, 0.16], trend: [54, 58, 60, 62, 64, 66] },
  fri_night: { baseTotal: 3914, dist4: [0.39, 0.16, 0.38, 0.07], trend: [68, 61, 52, 44, 37, 33] },
};

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

const round1 = (x) => Number(x.toFixed(1));

export function buildSimApiState({
  scenarioId = 'sat_pm',
  sampleMode = 'active',
  spikeEnabled = false,
  ipRegionId = 's_eunpyeong',
  userState = null,
}) {
  const nowMs = Date.now();

  if (sampleMode === 'empty') {
    const empty = createEmptyApiState(nowMs, 3);
    empty.suggestedRegionCode = ipRegionId || null;
    return empty;
  }

  const sc = SCENARIOS[scenarioId] || SCENARIOS.sat_pm;
  const meta = SIM_SCENARIO_META[scenarioId] || SIM_SCENARIO_META.sat_pm;
  const baseTotal = sampleMode === 'active' ? meta.baseTotal : Math.max(48, Math.round(meta.baseTotal * 0.025));

  const moodKeys = ['ok', 'hold', 'home', 'burn'];
  const moodCounts = {};
  moodKeys.forEach((k, idx) => {
    moodCounts[k] = Math.max(1, Math.round(baseTotal * meta.dist4[idx]));
  });
  if (userState?.selectedVoteId && Object.hasOwn(MOOD_TEMPS, userState.selectedVoteId)) {
    moodCounts[userState.selectedVoteId] += 1;
  }

  const totalVotes = moodKeys.reduce((sum, k) => sum + moodCounts[k], 0);
  const nationalTemp = round1(
    moodKeys.reduce((sum, k) => sum + MOOD_TEMPS[k] * moodCounts[k], 0) / Math.max(1, totalVotes),
  );

  const calcOne = (region) => {
    const [baseCount, offset] = SIM_CITY_BASE[region.id] || [10, 0];
    const isMy =
      userState?.myRegionId === region.id ||
      (region.id === 'seoul' && Boolean(userState?.myRegionId && userState.myRegionId.startsWith('s_')));
    const isSpike = spikeEnabled && region.id === 'seongnam';

    let votes = baseCount;
    if (sampleMode === 'cold') {
      const h = hashStr(region.id + sc.id);
      votes = h > 0.78 ? Math.floor(5 + h * 9) : Math.floor(h * 4.2);
    }
    if (isMy) votes += 1;
    if (isSpike) votes += 68;

    const noise = Math.round((hashStr(region.id + ':' + sc.id) - 0.5) * 8);
    let rawTemp = votes > 0 ? Math.max(12, Math.min(98, nationalTemp + offset + noise)) : null;
    if (isMy && rawTemp !== null && userState?.selectedVoteId) {
      rawTemp = (rawTemp * Math.max(1, votes - 1) + MOOD_TEMPS[userState.selectedVoteId]) / votes;
    }
    if (isSpike && rawTemp !== null) {
      rawTemp = Math.min(97, rawTemp + 15);
    }
    const topReason =
      votes > 0
        ? (isMy && userState?.selectedReasonId
            ? userState.selectedReasonId
            : REASON_TAGS[Math.floor(hashStr('r:' + region.id + sc.id) * REASON_TAGS.length)].id)
        : null;

    return {
      code: region.id,
      province: region.sido,
      votes,
      rawTemp: rawTemp === null ? null : round1(rawTemp),
      isFallback: votes < MIN_SAMPLE,
      isSpike,
      topReason,
    };
  };

  const natRaw = CITIES_NATIONAL.map(calcOne);
  const seoRaw = SEOUL_DISTRICTS.map(calcOne);
  const provAcc = {};

  natRaw.forEach((r) => {
    if (!provAcc[r.province]) provAcc[r.province] = { sum: 0, votes: 0 };
    if (r.votes > 0 && r.rawTemp !== null) {
      provAcc[r.province].sum += r.rawTemp * r.votes;
      provAcc[r.province].votes += r.votes;
    }
  });

  const provinces = {};
  Object.keys(provAcc).forEach((p) => {
    provinces[p] = {
      avgTemp: provAcc[p].votes > 0 ? round1(provAcc[p].sum / provAcc[p].votes) : null,
      votes: provAcc[p].votes,
    };
  });

  const seoVotes = seoRaw.reduce((s, d) => s + d.votes, 0);
  const seoSum = seoRaw.reduce((s, d) => s + (d.rawTemp ?? 0) * d.votes, 0);
  provinces['서울특별시'] = {
    avgTemp: seoVotes > 0 ? round1(seoSum / seoVotes) : null,
    votes: seoVotes,
  };

  const finalize = (r) => {
    const parentAvg = provinces[r.province]?.avgTemp ?? nationalTemp;
    const adjustedTemp = r.isFallback
      ? parentAvg
      : round1(bayesAdjust(r.isSpike ? r.votes * 0.45 : r.votes, r.rawTemp, nationalTemp, BAYES_M));
    return { ...r, adjustedTemp };
  };

  const finalized = [...natRaw.map(finalize), ...seoRaw.map(finalize)];
  const hot = finalized
    .filter((r) => !r.isFallback && r.adjustedTemp !== null && !r.code.startsWith('s_'))
    .sort((a, b) => b.adjustedTemp - a.adjustedTemp || b.votes - a.votes)[0];

  const kstHour = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(11, 13) + '시';
  const trendSeries = meta.trend.slice(0, 5).concat([Math.round(nationalTemp)]);
  const sparkline = trendSeries.map((temp, i) => ({
    hourLabel: kstHour(nowMs - (5 - i) * 3600000),
    avgTemp: temp,
    votes: Math.max(4, Math.round(totalVotes / 6)),
  }));

  const toIso = (ms) => new Date(ms + 9 * 3600000).toISOString().replace('Z', '+09:00');
  const ticker = [
    { regionCode: 's_mapo', mood: 'hold', createdAt: toIso(nowMs - 20000) },
    { regionCode: 'seongnam', mood: 'home', createdAt: toIso(nowMs - 65000) },
    { regionCode: 'suwon', mood: 'burn', createdAt: toIso(nowMs - 125000) },
    { regionCode: 'jeju_city', mood: 'ok', createdAt: toIso(nowMs - 150000) },
    { regionCode: 'busan', mood: 'home', createdAt: toIso(nowMs - 190000) },
  ];

  // Ensure region list matches ALL_REGIONS length
  void ALL_REGIONS;

  return {
    updatedAt: toIso(nowMs),
    windowHours: 3,
    national: {
      totalVotes,
      avgTemp: nationalTemp,
      delta1h: round1(trendSeries[5] - trendSeries[4]),
      verifiedRatio: 0.28,
      moodCounts,
      topReason: userState?.selectedReasonId || 'work',
    },
    sparkline,
    provinces,
    regions: finalized,
    hottestRegion: hot
      ? {
          code: hot.code,
          adjustedTemp: hot.adjustedTemp,
          votes: hot.votes,
          topReason: hot.topReason,
        }
      : null,
    ticker,
    suggestedRegionCode: ipRegionId || null,
  };
}
