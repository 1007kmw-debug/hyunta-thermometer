import { MOOD_TEMPS, REASON_TAGS } from '../data/copyByTime.js';
import { REGION_MAP } from '../data/regions.js';

const ANON_TOKEN_KEY = 'hyeonta_anon_token';
const USER_STATE_KEY = 'hyeonta_user_state_v2';
export const MAX_REGION_CHANGES = 2;
export const MOOD_REPLACE_HOURS = 2;

const DEFAULT_USER_STATE = {
  selectedVoteId: null,
  voteId: null,
  votedAt: null,
  selectedReasonId: null,
  myRegionId: null,
  isLocationVerified: false,
  regionChangesLeft: MAX_REGION_CHANGES,
  cooldownUntil: null,
  selectedSidoFilter: '경기도',
};

function generateToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getAnonToken() {
  try {
    const existing = localStorage.getItem(ANON_TOKEN_KEY);
    if (existing && existing.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(existing)) {
      return existing;
    }
    const next = generateToken();
    localStorage.setItem(ANON_TOKEN_KEY, next);
    return next;
  } catch {
    return generateToken();
  }
}

export function loadUserState() {
  try {
    const raw = localStorage.getItem(USER_STATE_KEY);
    if (!raw) return { ...DEFAULT_USER_STATE };
    const parsed = JSON.parse(raw);
    const next = { ...DEFAULT_USER_STATE, ...parsed };

    if (!next.selectedVoteId || !Object.hasOwn(MOOD_TEMPS, next.selectedVoteId)) {
      next.selectedVoteId = null;
    }
    if (next.selectedReasonId && !REASON_TAGS.some((t) => t.id === next.selectedReasonId)) {
      next.selectedReasonId = null;
    }
    if (next.myRegionId && !REGION_MAP.has(next.myRegionId)) {
      next.myRegionId = null;
      next.isLocationVerified = false;
    }
    if (next.cooldownUntil) {
      const untilMs = Date.parse(next.cooldownUntil);
      if (Number.isFinite(untilMs) && untilMs <= Date.now()) {
        next.regionChangesLeft = MAX_REGION_CHANGES;
        next.cooldownUntil = null;
      }
    }
    if (typeof next.regionChangesLeft !== 'number' || Number.isNaN(next.regionChangesLeft)) {
      next.regionChangesLeft = MAX_REGION_CHANGES;
    } else {
      next.regionChangesLeft = Math.max(0, Math.min(MAX_REGION_CHANGES, Math.round(next.regionChangesLeft)));
    }
    return next;
  } catch {
    return { ...DEFAULT_USER_STATE };
  }
}

export function saveUserState(state) {
  try {
    localStorage.setItem(
      USER_STATE_KEY,
      JSON.stringify({
        selectedVoteId: state.selectedVoteId,
        voteId: state.voteId,
        votedAt: state.votedAt,
        selectedReasonId: state.selectedReasonId,
        myRegionId: state.myRegionId,
        isLocationVerified: Boolean(state.isLocationVerified),
        regionChangesLeft: state.regionChangesLeft,
        cooldownUntil: state.cooldownUntil,
        selectedSidoFilter: state.selectedSidoFilter,
      }),
    );
  } catch {
    // ignore storage errors in restricted WebViews
  }
}

export function clearUserState() {
  try {
    localStorage.removeItem(USER_STATE_KEY);
  } catch {
    // ignore
  }
  return { ...DEFAULT_USER_STATE };
}

export function isWithinReplaceWindow(votedAt) {
  if (!votedAt) return false;
  const age = Date.now() - Number(votedAt);
  return age >= 0 && age < MOOD_REPLACE_HOURS * 3600000;
}
