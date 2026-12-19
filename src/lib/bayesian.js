export const BAYES_M = 10;
export const MIN_SAMPLE = 5;
export const NEUTRAL_COLOR = '#8B95A1';
export const EMPTY_MAP_FILL = '#DDE3EA';

export const TEMP_STOPS = [
  { t: 0, r: 49, g: 130, b: 246 },   // #3182F6
  { t: 25, r: 34, g: 184, b: 207 },  // #22B8CF
  { t: 50, r: 255, g: 176, b: 32 },  // #FFB020
  { t: 75, r: 255, g: 112, b: 67 },  // #FF7043
  { t: 100, r: 240, g: 68, b: 82 },  // #F04452
];

export function isValidTemp(temp) {
  return temp !== null && temp !== undefined && temp !== '' && Number.isFinite(Number(temp));
}

export function getTempColor(temp) {
  if (!isValidTemp(temp)) return NEUTRAL_COLOR;
  const v = Math.max(0, Math.min(100, Number(temp)));
  let lo = TEMP_STOPS[0];
  let hi = TEMP_STOPS[TEMP_STOPS.length - 1];
  for (let i = 0; i < TEMP_STOPS.length - 1; i++) {
    if (v >= TEMP_STOPS[i].t && v <= TEMP_STOPS[i + 1].t) {
      lo = TEMP_STOPS[i];
      hi = TEMP_STOPS[i + 1];
      break;
    }
  }
  const span = hi.t - lo.t || 1;
  const f = (v - lo.t) / span;
  const r = Math.round(lo.r + (hi.r - lo.r) * f);
  const g = Math.round(lo.g + (hi.g - lo.g) * f);
  const b = Math.round(lo.b + (hi.b - lo.b) * f);
  return `rgb(${r}, ${g}, ${b})`;
}

export function getTempStatus(temp) {
  if (!isValidTemp(temp)) {
    return { label: '⏳ 집계 중', bg: '#F2F4F6', color: '#4E5968' };
  }
  const v = Number(temp);
  if (v >= 80) return { label: '🔥 펄펄 끓는 중', bg: '#FFF0F1', color: '#E11D48' };
  if (v >= 62) return { label: '🌡️ 꽤 뜨거움', bg: '#FFF2EB', color: '#EA580C' };
  if (v >= 42) return { label: '😐 미지근함', bg: '#FFF8E6', color: '#C27803' };
  if (v >= 25) return { label: '🍃 선선함', bg: '#E6F9FC', color: '#0E7490' };
  return { label: '🧊 완전 쾌적', bg: '#E8F3FF', color: '#1B64DA' };
}

export function bayesAdjust(v, R, C, m = BAYES_M) {
  if (!isValidTemp(R) || !isValidTemp(C)) return null;
  const count = Math.max(0, Number(v) || 0);
  return (count / (count + m)) * Number(R) + (m / (count + m)) * Number(C);
}

export function formatTempText(temp, digits = 0) {
  if (!isValidTemp(temp)) return '--℃';
  return `${Number(temp).toFixed(digits)}℃`;
}

export function formatTempNumber(temp, digits = 0) {
  if (!isValidTemp(temp)) return '--';
  return Number(temp).toFixed(digits);
}
