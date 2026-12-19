import { reasons, snapshot, temperatures, WINDOW_HOURS } from "./aggregate.ts";
import { allowWrite, saveVote, voterHash, type VoteInput } from "./rateLimit.ts";
import { provinces, suggestRegion } from "./regions.ts";

export interface Env {
  DB: D1Database;
  HASH_SALT_SECRET: string;
  ALLOWED_ORIGINS?: string;
  WINDOW_HOURS?: string;
}

const validId = (x: unknown): x is string =>
  typeof x === "string" && x.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(x);
const validReason = (x: unknown) => reasons.some((tag) => tag === x);

function validVote(b: Record<string, unknown>): b is Record<string, unknown> & VoteInput {
  return (
    validId(b.anonToken) &&
    typeof b.mood === "string" &&
    Object.hasOwn(temperatures, b.mood) &&
    typeof b.regionCode === "string" &&
    provinces.has(b.regionCode) &&
    typeof b.locationVerified === "boolean" &&
    (b.reasonTag == null || validReason(b.reasonTag))
  );
}

const stateCacheKey = (url: URL, hours: number) =>
  new Request(new URL("/api/state?window=" + hours, url.origin));

async function sharedState(url: URL, env: Env, now: number, hours: number) {
  const cache = caches.default;
  const key = stateCacheKey(url, hours);
  const hit = await cache.match(key);
  if (hit) return hit.json<Awaited<ReturnType<typeof snapshot>>>();
  const state = await snapshot(env.DB, now, hours);
  await cache
    .put(
      key,
      Response.json(state, { headers: { "Cache-Control": "public, s-maxage=15, max-age=15" } }),
    )
    .catch(() => console.warn("State cache write failed"));
  return state;
}

async function invalidateStateCache(url: URL, hours: number) {
  try {
    await caches.default?.delete?.(stateCacheKey(url, hours));
  } catch {
    console.warn("State cache delete failed");
  }
}

const messages = {
  INVALID_INPUT: "입력값을 확인해 주세요.",
  RATE_LIMITED: "잠시 후 다시 시도해 주세요.",
  FORBIDDEN: "허용되지 않은 요청이에요.",
  NOT_FOUND: "요청한 경로를 찾을 수 없어요.",
  METHOD_NOT_ALLOWED: "지원하지 않는 요청 방식이에요.",
  CONFIG_ERROR: "서버 설정을 확인해 주세요.",
  INTERNAL_ERROR: "요청 처리 중 오류가 발생했어요.",
};

export default {
  async fetch(request: Request<unknown, IncomingRequestCfProperties>, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Origin" });
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
    const fail = (status: number, error: keyof typeof messages) =>
      json({ ok: false, error, message: messages[error] }, status);
    if (origin !== null) {
      const allowed =
        typeof env.ALLOWED_ORIGINS === "string"
          ? env.ALLOWED_ORIGINS.split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      if (!allowed.length) return fail(500, "CONFIG_ERROR");
      if (!origin || !allowed.includes(origin)) return fail(403, "FORBIDDEN");
      headers.set("Access-Control-Allow-Origin", origin);
    }
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      return new Response(null, { status: 204, headers });
    }

    const now = Date.now();
    const hours = env.WINDOW_HOURS === "24" ? 24 : WINDOW_HOURS;
    try {
      if (url.pathname === "/api/state") {
        if (request.method !== "GET") return fail(405, "METHOD_NOT_ALLOWED");
        const state = await sharedState(url, env, now, hours);
        return json({ ...state, suggestedRegionCode: suggestRegion(request.cf) });
      }
      if (!["/api/vote", "/api/reason"].includes(url.pathname)) return fail(404, "NOT_FOUND");
      if (request.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED");
      if (!env.HASH_SALT_SECRET) return fail(500, "CONFIG_ERROR");
      const hash = await voterHash(
        request.headers.get("CF-Connecting-IP") ?? "",
        request.headers.get("User-Agent") ?? "",
        env.HASH_SALT_SECRET,
        now,
      );
      if (!(await allowWrite(env.DB, hash, now))) return fail(429, "RATE_LIMITED");
      if (
        request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !==
        "application/json"
      )
        return fail(400, "INVALID_INPUT");
      const body = await request.json<Record<string, unknown>>().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body))
        return fail(400, "INVALID_INPUT");

      if (url.pathname === "/api/reason") {
        const { voteId, reasonTag, anonToken } = body;
        if (
          !validId(voteId) ||
          !validReason(reasonTag) ||
          (anonToken !== undefined && !validId(anonToken))
        )
          return fail(400, "INVALID_INPUT");
        const result = await env.DB.prepare(
          `UPDATE votes SET reason_tag = ?
          WHERE id = ? AND (anon_token = ? OR voter_hash = ?) RETURNING id`,
        )
          .bind(reasonTag, voteId, anonToken ?? null, hash)
          .first();
        if (!result) return fail(403, "FORBIDDEN");
        await invalidateStateCache(url, hours);
        return json({ ok: true, reasonTag });
      }

      if (!validVote(body)) return fail(400, "INVALID_INPUT");
      const saved = await saveVote(env.DB, body, hash, now);
      if (!saved)
        return json(
          {
            ok: false,
            error: "REGION_COOLDOWN",
            message: "동네는 하루에 2번까지만 바꿀 수 있어요.",
          },
          429,
        );
      await invalidateStateCache(url, hours);
      const { national: stateSummary } = await snapshot(env.DB, now, hours);
      return json({ ok: true, ...saved, stateSummary });
    } catch {
      return fail(500, "INTERNAL_ERROR");
    }
  },
} satisfies ExportedHandler<Env>;
