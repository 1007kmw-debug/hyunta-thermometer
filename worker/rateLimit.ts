import { kstTime, type Mood, type Reason } from "./aggregate.ts";

export const MOOD_REPLACE_HOURS = 2;
export const MAX_WRITES_PER_MINUTE = 30;
const KST = 9 * 3600000;
export const kstDate = (now: number) => new Date(now + KST).toISOString().slice(0, 10);

export async function voterHash(ip: string, ua: string, secret: string, now: number) {
  const data = new TextEncoder().encode([ip, ua, secret, kstDate(now)].join("|"));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function allowWrite(db: D1Database, hash: string, now: number) {
  const minute = Math.floor(now / 60000);
  const [, result] = await db.batch<Record<string, unknown>>([
    db.prepare("DELETE FROM rate_limits WHERE minute < ?").bind(minute - 1),
    db
      .prepare(
        `INSERT INTO rate_limits VALUES (?, ?, 1)
      ON CONFLICT(voter_hash) DO UPDATE SET
        hits = CASE WHEN minute = excluded.minute THEN hits + 1 ELSE 1 END,
        minute = excluded.minute RETURNING hits`,
      )
      .bind(hash, minute),
  ]);
  return Number(result.results[0].hits) <= MAX_WRITES_PER_MINUTE;
}

export interface VoteInput {
  anonToken: string;
  regionCode: string;
  mood: Mood;
  locationVerified: boolean;
  reasonTag?: Reason | null;
}

// D1 batches are transactional. The request marker guards the second statement
// when the first UPDATE was declined, including simultaneous submissions.
export async function saveVote(db: D1Database, input: VoteInput, hash: string, now: number) {
  const { anonToken, regionCode, mood, reasonTag, locationVerified } = input;
  const id = crypto.randomUUID();
  const [change, vote] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `INSERT INTO region_changes VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(anon_token) DO UPDATE SET
        changes_today = (CASE WHEN kst_date = excluded.kst_date THEN changes_today ELSE 0 END)
                        + (region_code <> excluded.region_code),
        region_code = excluded.region_code, kst_date = excluded.kst_date,
        request_id = excluded.request_id
      WHERE kst_date <> excluded.kst_date OR changes_today < 2 OR region_code = excluded.region_code
      RETURNING changes_today`,
      )
      .bind(anonToken, regionCode, kstDate(now), id),
    db
      .prepare(
        `INSERT INTO votes
      (id, region_code, mood, reason_tag, location_verified, voter_hash, anon_token, created_at)
      SELECT COALESCE((SELECT id FROM votes WHERE anon_token = ? AND created_at > ?
                       ORDER BY created_at DESC LIMIT 1), ?), ?, ?, ?, ?, ?, ?, ?
      FROM region_changes WHERE anon_token = ? AND request_id = ?
      ON CONFLICT(id) DO UPDATE SET region_code = excluded.region_code,
        mood = excluded.mood, reason_tag = excluded.reason_tag,
        location_verified = excluded.location_verified, voter_hash = excluded.voter_hash,
        created_at = excluded.created_at RETURNING id`,
      )
      .bind(
        anonToken,
        now - MOOD_REPLACE_HOURS * 3600000,
        id,
        regionCode,
        mood,
        reasonTag ?? null,
        Number(locationVerified),
        hash,
        anonToken,
        now,
        anonToken,
        id,
      ),
  ]);
  if (!change.results.length) return null;
  const voteId = String(vote.results[0].id);
  const regionChangesLeft = 2 - Number(change.results[0].changes_today);
  const midnight = (Math.floor((now + KST) / 86400000) + 1) * 86400000 - KST;
  return {
    voteId,
    replaced: voteId !== id,
    regionChangesLeft,
    cooldownUntil: regionChangesLeft ? null : kstTime(midnight),
  };
}
