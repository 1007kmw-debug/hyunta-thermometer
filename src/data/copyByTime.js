// worker/aggregate.ts와 정확히 일치하는 감정 온도·이유 태그 ID + 시간대별 카피
export const MOOD_TEMPS = {
  ok: 15,
  hold: 45,
  home: 75,
  burn: 98,
};

export const MOOD_KEYS = ['ok', 'hold', 'home', 'burn'];

export const REASON_TAGS = [
  { id: 'work', label: '업무·공부' },
  { id: 'commute', label: '통근·날씨' },
  { id: 'people', label: '인간관계' },
  { id: 'tired', label: '그냥 피곤' },
];

export function getReasonLabel(id) {
  if (!id) return null;
  return REASON_TAGS.find((t) => t.id === id)?.label ?? null;
}

export const SCENARIOS = {
  sat_pm: {
    id: 'sat_pm',
    dateTag: '[12.19 토 16:40]',
    timeOnly: '16:40',
    headline: '지금 이 순간,\n당신의 주말 기분은?',
    dynamicLabel: '집 가고 싶다',
    dynamicSub: '주말 순삭 중',
    oneLiner: '토요일 오후 4시 반, 벌써 주말 순삭 느낌 올라오는 중.',
  },
  mon_am: {
    id: 'mon_am',
    dateTag: '[12.21 월 08:40]',
    timeOnly: '08:40',
    headline: '월요일 아침,\n지금 멘탈은 몇 도예요?',
    dynamicLabel: '집 가고 싶다',
    dynamicSub: '월요병 시동 중',
    oneLiner: '출근길·등굣길 전국이 동시에 뜨거운 월요일 아침입니다.',
  },
  wed_pm: {
    id: 'wed_pm',
    dateTag: '[12.23 수 15:20]',
    timeOnly: '15:20',
    headline: '주중 한가운데,\n지금 배터리 몇 도예요?',
    dynamicLabel: '집 가고 싶다',
    dynamicSub: '퇴근·하교 마렵다',
    oneLiner: '수요일 오후 3시, 퇴근까지 아직 두 시간 반 남았네요.',
  },
  fri_night: {
    id: 'fri_night',
    dateTag: '[12.25 금 20:15]',
    timeOnly: '20:15',
    headline: '드디어 금요일 밤,\n지금 기분 온도는?',
    dynamicLabel: '집 가고 싶다',
    dynamicSub: '아직 안 끝남',
    oneLiner: '일주일 버틴 전국이 모처럼 선선하게 식어가는 중!',
  },
  weekday_am: {
    id: 'weekday_am',
    dateTag: '[평일 오전]',
    timeOnly: '09:00',
    headline: '오늘 하루 시작,\n지금 기분 온도는 몇 도예요?',
    dynamicLabel: '집 가고 싶다',
    dynamicSub: '벌써 퇴근 마렵다',
    oneLiner: '오늘 오전 전국의 체감 온도를 실시간으로 모으고 있어요.',
  },
  dawn: {
    id: 'dawn',
    dateTag: '[새벽]',
    timeOnly: '02:00',
    headline: '이 시간에도 깨 있네요,\n지금 멘탈 온도는?',
    dynamicLabel: '집 가고 싶다',
    dynamicSub: '이불 밖은 위험',
    oneLiner: '조용한 새벽, 깨어 있는 사람들의 온도가 모이고 있어요.',
  },
};

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const KST_MS = 9 * 3600000;

export function formatKstMeta(input) {
  const date = input ? new Date(input) : new Date();
  const ms = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  const kst = new Date(ms + KST_MS);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kst.getUTCDate()).padStart(2, '0');
  const dow = WEEKDAYS_KO[kst.getUTCDay()];
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const min = String(kst.getUTCMinutes()).padStart(2, '0');
  return {
    dateTag: `[${mm}.${dd} ${dow} ${hh}:${min}]`,
    timeOnly: `${hh}:${min}`,
    dayOfWeek: kst.getUTCDay(),
    hour: kst.getUTCHours(),
  };
}

export function getAutoScenarioId(input) {
  const { dayOfWeek, hour } = formatKstMeta(input);
  if (hour >= 0 && hour < 6) return 'dawn';
  if (dayOfWeek === 1 && hour >= 6 && hour < 12) return 'mon_am';
  if (dayOfWeek === 5 && hour >= 18) return 'fri_night';
  if (dayOfWeek === 0 || dayOfWeek === 6) return 'sat_pm';
  if (hour >= 6 && hour < 12) return 'weekday_am';
  return 'wed_pm';
}

export function getMoodButtons(scenarioId = 'sat_pm', buttonMode = 4) {
  const sc = SCENARIOS[scenarioId] || SCENARIOS.sat_pm;
  if (buttonMode === 3) {
    return [
      { id: 'ok', emoji: '😎', label: '살만함', sub: '오늘 쾌적함', temp: MOOD_TEMPS.ok, color: '#3182F6' },
      { id: 'hold', emoji: '🫠', label: '버티는 중', sub: '무난하게 통과', temp: MOOD_TEMPS.hold, color: '#FFB020' },
      { id: 'burn', emoji: '🤯', label: '멘탈 나감', sub: '휴식 필요', temp: MOOD_TEMPS.burn, color: '#F04452' },
    ];
  }
  return [
    { id: 'ok', emoji: '😎', label: '살만함', sub: '컨디션 양호', temp: MOOD_TEMPS.ok, color: '#3182F6' },
    { id: 'hold', emoji: '🫠', label: '버티는 중', sub: '천천히 진행', temp: MOOD_TEMPS.hold, color: '#FFB020' },
    { id: 'home', emoji: '🏃', label: sc.dynamicLabel, sub: sc.dynamicSub, temp: MOOD_TEMPS.home, color: '#FF7043' },
    { id: 'burn', emoji: '🤯', label: '멘탈 나감', sub: '배터리 방전', temp: MOOD_TEMPS.burn, color: '#F04452' },
  ];
}

export function getMoodLabel(moodId, scenarioId = 'sat_pm') {
  const btns = getMoodButtons(scenarioId, 4);
  return btns.find((b) => b.id === moodId)?.label ?? moodId ?? '';
}

export function getMoodButton(moodId, scenarioId = 'sat_pm', buttonMode = 4) {
  const btns = getMoodButtons(scenarioId, buttonMode);
  return btns.find((b) => b.id === moodId) ?? getMoodButtons(scenarioId, 4).find((b) => b.id === moodId) ?? null;
}
