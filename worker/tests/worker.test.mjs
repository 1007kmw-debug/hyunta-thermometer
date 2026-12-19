import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import worker from "../index.ts";
import { aggregate, bayesAdjust, HOUR } from "../aggregate.ts";
import { kstDate, voterHash, MAX_WRITES_PER_MINUTE } from "../rateLimit.ts";
import { regions } from "../regions.ts";

const now = Date.parse("2026-12-19T23:59:00+09:00");
const row = (regionCode, mood, count, age = HOUR) => ({
  regionCode,
  mood,
  count,
  createdAt: now - age,
});
const city = (s, code) => s.regions.find((r) => r.code === code);

test("all 80 national sites and 25 districts match prototype", () => {
  const html = readFileSync(new URL("../../prototype/index.v2.html", import.meta.url), "utf8");
  const sites = ["CITIES_NATIONAL", "SEOUL_DISTRICTS"].map((name) => {
    const block = html.split("const " + name + " = [")[1].split("];")[0];
    return [
      ...block.matchAll(/id: '([^']+)'.*?sido: '([^']+)', lon: ([\d.]+), lat: ([\d.]+)/g),
    ].map(([, regionCode, province, x, y]) => ({ regionCode, province, lon: +x, lat: +y }));
  });
  assert.deepEqual(
    sites.map((x) => x.length),
    [80, 25],
  );
  assert.deepEqual(regions, sites.flat());
  assert.equal(new Set(regions.map((r) => r.regionCode)).size, 105);
});

test("Bayesian shrinkage and exclusion of tiny samples", () => {
  assert.equal(bayesAdjust(2, 98, 50), 58);
  const tiny = row("suwon", "burn", 2);
  assert.equal(aggregate([tiny], now).hottestRegion, null);
  const s = aggregate([tiny, row("busan", "hold", 5)], now);
  assert.equal(s.hottestRegion.code, "busan");
  assert.equal(s.hottestRegion.adjustedTemp, 55.1);
});

test("fallback uses vote-weighted province, not national mean", () => {
  const s = aggregate(
    [row("suwon", "burn", 2), row("goyang", "ok", 8), row("busan", "home", 8)],
    now,
  );
  assert.equal(city(s, "suwon").isFallback, true);
  assert.equal(city(s, "suwon").adjustedTemp, 31.6);
  assert.deepEqual(s.provinces["경기도"], { avgTemp: 31.6, votes: 10 });
  assert.equal(city(s, "goyang").isFallback, false);
});

test("HOT ranks adjusted means and breaks ties by count", () => {
  const winner = (rows) => aggregate(rows, now).hottestRegion.code;
  assert.equal(winner([row("suwon", "ok", 20), row("busan", "home", 5)]), "busan");
  assert.equal(winner([row("suwon", "hold", 5), row("busan", "hold", 6)]), "busan");
});

test("10-minute burst dampens rank temporarily; sustained volume is normal", () => {
  const rows = [row("suwon", "burn", 10, 0), row("busan", "home", 20), row("seoul", "ok", 80)];
  const s = aggregate(rows, now);
  assert.equal(city(s, "suwon").isSpike, true);
  assert.ok(city(s, "suwon").adjustedTemp < bayesAdjust(10, 98, s.national.avgTemp));
  assert.equal(s.hottestRegion.code, "busan");
  const later = aggregate(rows, now + HOUR / 6);
  assert.equal(city(later, "suwon").isSpike, false);
  assert.equal(later.hottestRegion.code, "suwon");
  assert.equal(city(aggregate([...rows, row("suwon", "burn", 170)], now), "suwon").isSpike, false);
});

test("six hourly buckets, delta and 24h extension", () => {
  const rows = [
    row("suwon", "ok", 1, 0),
    row("busan", "home", 2),
    row("seoul", "burn", 1, 5 * HOUR),
    row("seoul", "hold", 1, 23 * HOUR),
    row("busan", "hold", 1, 24 * HOUR),
  ];
  const s = aggregate(rows, now);
  assert.equal(s.national.totalVotes, 3);
  assert.equal(s.national.delta1h, -60);
  assert.deepEqual(
    s.sparkline.map((h) => h.avgTemp),
    [98, null, null, null, 75, 15],
  );
  assert.equal(aggregate(rows, now, 24).national.totalVotes, 5);
});

test("KST salt rotation and exact digest", async () => {
  const ip = "192.0.2.42";
  const hash = (t) => voterHash(ip, "ua", "secret", t);
  const digest = await hash(now);
  assert.equal(
    digest,
    createHash("sha256")
      .update(ip + "|ua|secret|2026-12-19")
      .digest("hex"),
  );
  assert.equal(digest, await hash(now - HOUR));
  assert.ok(!digest.includes(ip));
  assert.equal(kstDate(now + 60000), "2026-12-20");
  assert.notEqual(digest, await hash(now + 60000));
});

test("ticker uses an explicit public allowlist", () => {
  const secret = { ...row("s_mapo", "home", 1), anonToken: "a", voterHash: "b", ip: "192.0.2.1" };
  assert.deepEqual(aggregate([secret], now).ticker, [
    { regionCode: "s_mapo", mood: "home", createdAt: "2026-12-19T22:59:00.000+09:00" },
  ]);
  assert.deepEqual(aggregate([], now).ticker, []);
});

// Exercise the real SQL in SQLite, adapting only D1's result and batch interfaces.
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  t.after(() => {
    db.close();
    delete globalThis.caches;
  });
  t.mock.timers.enable({ apis: ["Date"], now });
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return { all: () => ({ results: stmt.all(...args) }), first: () => stmt.get(...args) };
        },
      };
    },
    batch(stmts) {
      db.exec("BEGIN");
      try {
        const results = stmts.map((s) => s.all());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const cache = new Map();
  globalThis.caches = {
    default: {
      async put(k, v) {
        cache.set(k.url, v.clone());
      },
      async match(k) {
        return cache.get(k.url)?.clone();
      },
      async delete(k) {
        return cache.delete(k.url);
      },
    },
  };
  const env = { DB, HASH_SALT_SECRET: "local", ALLOWED_ORIGINS: "https://a.test, https://b.test" };
  async function call(
    path,
    body,
    { ip = "192.0.2.1", cf, origin = "https://a.test", method } = {},
  ) {
    const req = new Request("https://worker.test/api/" + path, {
      method: method ?? (body ? "POST" : "GET"),
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip, Origin: origin },
    });
    req.cf = cf;
    const res = await worker.fetch(req, env);
    return { status: res.status, headers: res.headers, data: res.body ? await res.json() : null };
  }
  const vote = (overrides = {}, opts) =>
    call(
      "vote",
      {
        anonToken: "user-1",
        mood: "home",
        regionCode: "suwon",
        locationVerified: false,
        reasonTag: null,
        ...overrides,
      },
      opts,
    );
  return { call, vote, cache, db, env };
}

test("replace before two hours; new vote at boundary", async (t) => {
  const { vote } = fixture(t);
  const a = (await vote()).data;
  assert.equal(a.replaced, false);
  t.mock.timers.tick(2 * HOUR - 1);
  const b = (await vote({ mood: "burn" })).data;
  assert.equal(b.replaced, true);
  assert.equal(b.voteId, a.voteId);
  assert.equal(b.stateSummary.totalVotes, 1);
  assert.equal(b.stateSummary.avgTemp, 98);
  t.mock.timers.tick(2 * HOUR);
  const c = (await vote()).data;
  assert.equal(c.replaced, false);
  assert.notEqual(c.voteId, b.voteId);
  assert.equal(c.stateSummary.totalVotes, 2);
});

test("third change blocked atomically; reset at KST midnight", async (t) => {
  const { vote, db } = fixture(t);
  assert.equal((await vote()).data.regionChangesLeft, 2);
  assert.equal((await vote({ regionCode: "busan" })).data.regionChangesLeft, 1);
  const last = (await vote({ regionCode: "seoul" })).data;
  assert.equal(last.regionChangesLeft, 0);
  assert.equal(Date.parse(last.cooldownUntil), now + 60000);
  const denied = await vote();
  assert.equal(denied.status, 429);
  assert.deepEqual(denied.data, {
    ok: false,
    error: "REGION_COOLDOWN",
    message: "동네는 하루에 2번까지만 바꿀 수 있어요.",
  });
  assert.equal(db.prepare("SELECT region_code FROM votes").get().region_code, "seoul");
  assert.equal((await vote({ regionCode: "seoul", mood: "ok" })).status, 200);
  t.mock.timers.tick(60000);
  assert.equal((await vote()).data.regionChangesLeft, 1);
  assert.equal((await vote({ regionCode: "busan" })).data.regionChangesLeft, 0);
  assert.equal((await vote()).status, 429);
});

test("reason validates tags and either ownership proof", async (t) => {
  const { vote, call } = fixture(t);
  const { voteId } = (await vote()).data;
  const input = { voteId, anonToken: "other", reasonTag: "work" };
  const stranger = { ip: "192.0.2.2" };
  assert.equal((await call("reason", { ...input, reasonTag: "bad" })).status, 400);
  const denied = await call("reason", input, stranger);
  assert.equal(denied.status, 403);
  assert.equal(denied.data.error, "FORBIDDEN");
  assert.deepEqual((await call("reason", { ...input, anonToken: "user-1" }, stranger)).data, {
    ok: true,
    reasonTag: "work",
  });
  assert.deepEqual((await call("reason", { voteId, reasonTag: "people" })).data, {
    ok: true,
    reasonTag: "people",
  });
  assert.equal((await call("state")).data.national.topReason, "people");
});

test("chapter 5 state and per-request recommendations on a shared cache hit", async (t) => {
  const { call, vote, cache, db } = fixture(t);
  for (let i = 0; i < 5; i++) {
    const res = await vote({
      anonToken: "token-" + i,
      locationVerified: i === 0,
      reasonTag: "tired",
    });
    assert.equal(res.status, 200);
    assert.deepEqual(
      Object.keys(res.data).sort(),
      ["ok", "replaced", "regionChangesLeft", "voteId", "cooldownUntil", "stateSummary"].sort(),
    );
  }
  const first = await call("state", undefined, { cf: { latitude: "37.27", longitude: "127.02" } });
  assert.equal(first.status, 200);
  assert.match(first.headers.get("cache-control"), /no-store/);
  const s = first.data;
  assert.deepEqual(
    Object.keys(s).sort(),
    [
      "updatedAt",
      "windowHours",
      "national",
      "sparkline",
      "provinces",
      "regions",
      "hottestRegion",
      "ticker",
      "suggestedRegionCode",
    ].sort(),
  );
  assert.equal(s.updatedAt, "2026-12-19T23:59:00.000+09:00");
  assert.equal(s.windowHours, 3);
  assert.deepEqual(s.national, {
    totalVotes: 5,
    avgTemp: 75,
    delta1h: null,
    verifiedRatio: 0.2,
    moodCounts: { ok: 0, hold: 0, home: 5, burn: 0 },
    topReason: "tired",
  });
  assert.equal(s.sparkline.length, 6);
  assert.deepEqual(s.sparkline[5], { hourLabel: "23시", avgTemp: 75, votes: 5 });
  assert.equal(s.regions.length, 105);
  assert.deepEqual(s.provinces["경기도"], { avgTemp: 75, votes: 5 });
  assert.deepEqual(s.hottestRegion, {
    code: "suwon",
    adjustedTemp: 75,
    votes: 5,
    topReason: "tired",
  });
  assert.deepEqual(city(s, "suwon"), {
    ...s.hottestRegion,
    province: "경기도",
    rawTemp: 75,
    isFallback: false,
    isSpike: false,
  });
  assert.equal(s.ticker.length, 5);
  for (const item of s.ticker)
    assert.deepEqual(Object.keys(item).sort(), ["createdAt", "mood", "regionCode"]);
  assert.equal(s.suggestedRegionCode, "suwon");
  const entry = [...cache.values()][0];
  assert.match(entry.headers.get("cache-control"), /s-maxage=15/);
  const snapshot = await entry.clone().json();
  assert.ok(!Object.hasOwn(snapshot, "suggestedRegionCode"));
  assert.doesNotMatch(JSON.stringify(snapshot), /token-|anonToken|voterHash|192\.0\.2/);
  db.exec("DELETE FROM votes");
  const second = await call("state", undefined, {
    cf: { latitude: "37.556", longitude: "126.908" },
  });
  assert.deepEqual(second.data, { ...s, suggestedRegionCode: "s_mapo" });
  assert.equal((await call("state")).data.suggestedRegionCode, null);
});

test("D1 groups respect rolling boundaries and window-specific cache keys", async (t) => {
  const { call, vote, env } = fixture(t);
  await vote();
  t.mock.timers.tick(4 * HOUR);
  await vote({ mood: "ok" });
  const s = (await call("state")).data;
  assert.equal(s.national.totalVotes, 1);
  assert.equal(s.sparkline[1].avgTemp, 75);
  env.WINDOW_HOURS = "24";
  const extended = (await call("state")).data;
  assert.equal(extended.national.totalVotes, 2);
  assert.equal(extended.windowHours, 24);
});

test("preflight, blocked origins and invalid vote fields", async (t) => {
  const { vote, call } = fixture(t);
  const origin = "https://b.test";
  const preflight = await call("vote", undefined, { origin, method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal((await vote({}, { origin: "https://evil.test" })).status, 403);
  for (const invalid of [
    { anonToken: "" },
    { mood: "constructor" },
    { regionCode: "unknown" },
    { locationVerified: 1 },
    { reasonTag: "anything" },
  ]) {
    const res = await vote(invalid);
    assert.equal(res.status, 400);
    assert.equal(res.data.error, "INVALID_INPUT");
    assert.ok(res.data.message);
  }
  assert.equal((await call("state")).data.national.totalVotes, 0);
});

test("write limit is independent of token and expires", async (t) => {
  const { vote } = fixture(t);
  for (let i = 0; i < MAX_WRITES_PER_MINUTE; i++) assert.equal((await vote()).status, 200);
  const denied = await vote({ anonToken: "new" });
  assert.equal(denied.status, 429);
  assert.equal(denied.data.error, "RATE_LIMITED");
  t.mock.timers.tick(120000);
  assert.equal((await vote()).status, 200);
});

test("POST /api/vote and /api/reason invalidate state cache safely", async (t) => {
  const { call, vote, cache } = fixture(t);
  assert.equal((await call("state")).data.national.totalVotes, 0);
  assert.equal(cache.size, 1);

  const voteRes = await vote({ mood: "burn", reasonTag: null });
  assert.equal(voteRes.status, 200);
  assert.equal(cache.size, 0);
  const afterVote = (await call("state")).data;
  assert.equal(afterVote.national.totalVotes, 1);
  assert.equal(afterVote.national.topReason, null);
  assert.equal(cache.size, 1);

  const reasonRes = await call("reason", { voteId: voteRes.data.voteId, reasonTag: "work" });
  assert.equal(reasonRes.status, 200);
  assert.equal(cache.size, 0);
  const afterReason = (await call("state")).data;
  assert.equal(afterReason.national.topReason, "work");

  // Cache delete failures must not break vote responses
  globalThis.caches.default.delete = async () => {
    throw new Error("cache down");
  };
  const resilientVote = await vote({ anonToken: "user-2", mood: "ok" });
  assert.equal(resilientVote.status, 200);
});

test("missing or empty ALLOWED_ORIGINS returns CONFIG_ERROR instead of 500 INTERNAL_ERROR", async (t) => {
  const { call, env } = fixture(t);
  env.ALLOWED_ORIGINS = "";
  const emptyRes = await call("state", undefined, { origin: "https://a.test" });
  assert.equal(emptyRes.status, 500);
  assert.equal(emptyRes.data.error, "CONFIG_ERROR");

  delete env.ALLOWED_ORIGINS;
  const missingRes = await call("state", undefined, { origin: "https://a.test" });
  assert.equal(missingRes.status, 500);
  assert.equal(missingRes.data.error, "CONFIG_ERROR");
});

test("hottestRegion excludes s_* districts and avoids double-counting seoul vs s_*", () => {
  const onlySeoulDistrict = aggregate([row("s_gangnam", "burn", 10)], now);
  assert.equal(onlySeoulDistrict.hottestRegion, null);
  assert.equal(onlySeoulDistrict.national.totalVotes, 10);
  assert.deepEqual(onlySeoulDistrict.provinces["서울특별시"], { avgTemp: 98, votes: 10 });
  assert.equal(city(onlySeoulDistrict, "seoul").isFallback, true);
  assert.equal(city(onlySeoulDistrict, "seoul").adjustedTemp, 98);

  const mixed = aggregate([row("s_gangnam", "burn", 10), row("busan", "hold", 5)], now);
  assert.equal(mixed.hottestRegion.code, "busan");
  assert.equal(mixed.national.totalVotes, 15);
  assert.deepEqual(mixed.provinces["서울특별시"], { avgTemp: 98, votes: 10 });

  const seoulAndDistrict = aggregate([row("seoul", "ok", 5), row("s_mapo", "burn", 5)], now);
  assert.equal(seoulAndDistrict.national.totalVotes, 10);
  assert.deepEqual(seoulAndDistrict.provinces["서울특별시"], { avgTemp: 56.5, votes: 10 });
  assert.equal(seoulAndDistrict.hottestRegion.code, "seoul");
});
