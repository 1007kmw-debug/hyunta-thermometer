import { provinces, regions } from "./regions.ts";

export const temperatures = { ok: 15, hold: 45, home: 75, burn: 98 } as const;
export type Mood = keyof typeof temperatures;
export const reasons = ["work", "commute", "people", "tired"] as const;
export type Reason = (typeof reasons)[number];
export const HOUR = 3600000;
export const SPIKE_WINDOW = HOUR / 6;
export const SPIKE_MIN = 10;
export const SPIKE_RATIO = 4;
export const SPIKE_WEIGHT = 0.45;
export const MIN_SAMPLE = 5;
export const WINDOW_HOURS = 3;

export function bayesAdjust(v: number, R: number, C: number, m = 10) {
  return (v * R + m * C) / (v + m);
}

export interface Vote {
  regionCode: string;
  mood: Mood;
  createdAt: number;
  reasonTag?: Reason | null;
  count?: number;
  verified?: number;
}

export const kstTime = (ms: number) => new Date(ms + 9 * HOUR).toISOString().replace("Z", "+09:00");
const round = (x: number | null) => (x === null ? null : Number(x.toFixed(1)));

class Sample {
  verified = 0;
  tags = { work: 0, commute: 0, people: 0, tired: 0 };
  get topReason() {
    return (
      reasons.filter((r) => this.tags[r]).sort((a, b) => this.tags[b] - this.tags[a])[0] ?? null
    );
  }
  votes = 0;
  sum = 0;
  add(v: Vote) {
    const n = v.count ?? 1;
    this.votes += n;
    this.verified += v.verified ?? 0;
    if (v.reasonTag) this.tags[v.reasonTag] += n;
    this.sum += temperatures[v.mood] * n;
  }
  get mean() {
    return this.votes ? this.sum / this.votes : null;
  }
}

function sampleFor(map: Map<string, Sample>, key: string) {
  if (!map.has(key)) map.set(key, new Sample());
  return map.get(key)!;
}

export function aggregate(rows: Vote[], now: number, hours = WINDOW_HOURS, recent = rows) {
  const national = new Sample();
  const hourly = Array.from({ length: 6 }, () => new Sample());
  const cities = new Map<string, Sample>(),
    parents = new Map<string, Sample>();
  const bursts = new Map<string, Map<Mood, { last: number; prior: number }>>();
  const moodCounts = { ok: 0, hold: 0, home: 0, burn: 0 };

  for (const row of rows) {
    const age = now - row.createdAt;
    const { regionCode, mood, count = 1 } = row;
    const province = provinces.get(regionCode);
    if (!province || age < 0) continue;
    if (age < 6 * HOUR) hourly[5 - Math.floor(age / HOUR)].add(row);
    if (age >= hours * HOUR) continue;
    national.add(row);
    moodCounts[mood] += count;

    sampleFor(cities, regionCode).add(row);
    sampleFor(parents, province).add(row);
    if (!bursts.has(regionCode)) bursts.set(regionCode, new Map());
    const byMood = bursts.get(regionCode)!;
    const pair = byMood.get(mood) ?? { last: 0, prior: 0 };
    if (age < SPIKE_WINDOW) pair.last += count;
    else pair.prior += count;
    byMood.set(mood, pair);
  }

  const baselineIntervals = (hours * HOUR) / SPIKE_WINDOW - 1;
  const stats = regions.map(({ regionCode, province }) => {
    const { votes, mean: rawTemp, topReason } = cities.get(regionCode) ?? new Sample();
    const isFallback = votes < MIN_SAMPLE;
    const isSpike = Array.from(bursts.get(regionCode)?.values() ?? []).some(
      ({ last, prior }) => last >= SPIKE_MIN && last >= (SPIKE_RATIO * prior) / baselineIntervals,
    );
    // The API has one map temperature field. Rank before rounding.
    const adjustedTemp = isFallback
      ? (parents.get(province)?.mean ?? national.mean)
      : bayesAdjust(votes * (isSpike ? SPIKE_WEIGHT : 1), rawTemp!, national.mean!);
    return {
      code: regionCode,
      province,
      votes,
      rawTemp: round(rawTemp),
      adjustedTemp,
      isFallback,
      isSpike,
      topReason,
    };
  });
  const hot = stats
    .filter((r) => !r.isFallback && !r.code.startsWith("s_"))
    .sort((a, b) => b.adjustedTemp! - a.adjustedTemp! || b.votes - a.votes)[0];
  const hottestRegion = hot
    ? {
        code: hot.code,
        adjustedTemp: round(hot.adjustedTemp),
        votes: hot.votes,
        topReason: hot.topReason,
      }
    : null;
  const sparkline = hourly.map((h, i) => ({
    hourLabel: kstTime(now - (5 - i) * HOUR).slice(11, 13) + "시",
    avgTemp: round(h.mean),
    votes: h.votes,
  }));
  const delta1h =
    hourly[5].mean === null || hourly[4].mean === null
      ? null
      : round(hourly[5].mean - hourly[4].mean);
  const provinceStats = Object.fromEntries(
    [...new Set(provinces.values())].map((key) => {
      const s = parents.get(key);
      return [key, { avgTemp: round(s?.mean ?? null), votes: s?.votes ?? 0 }];
    }),
  );
  const ticker = recent
    .filter((v) => v.createdAt <= now && v.createdAt > now - hours * HOUR)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 10)
    .map(({ regionCode, mood, createdAt }) => ({
      regionCode,
      mood,
      createdAt: kstTime(createdAt),
    }));
  return {
    updatedAt: kstTime(now),
    windowHours: hours,
    national: {
      totalVotes: national.votes,
      avgTemp: round(national.mean),
      delta1h,
      verifiedRatio: national.votes ? Number((national.verified / national.votes).toFixed(2)) : 0,
      moodCounts,
      topReason: national.topReason,
    },
    sparkline,
    provinces: provinceStats,
    regions: stats.map((r) => ({ ...r, adjustedTemp: round(r.adjustedTemp) })),
    hottestRegion,
    ticker,
  };
}

// Group only votes that share all relevant time boundaries. Fetch real ticker
// rows separately so no identifiers or individual history enter the snapshot.
export async function snapshot(db: D1Database, now: number, hours: number) {
  const [groups, latest] = await db.batch<Vote>([
    db
      .prepare(
        `SELECT region_code AS regionCode, mood, reason_tag AS reasonTag,
        SUM(location_verified) AS verified, MAX(created_at) AS createdAt, COUNT(*) AS count FROM votes
      WHERE created_at > ? AND created_at <= ?
      GROUP BY region_code, mood, reason_tag, CAST((? - created_at) / ? AS INTEGER), created_at > ?`,
      )
      .bind(now - Math.max(hours, 6) * HOUR, now, now, HOUR, now - SPIKE_WINDOW),
    db
      .prepare(
        `SELECT region_code AS regionCode, mood, created_at AS createdAt FROM votes
      WHERE created_at > ? AND created_at <= ? ORDER BY created_at DESC, rowid DESC LIMIT 10`,
      )
      .bind(now - hours * HOUR, now),
  ]);
  return aggregate(groups.results, now, hours, latest.results);
}
