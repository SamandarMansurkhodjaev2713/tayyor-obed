import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createWorker } from "../server/index.mjs";

const schema = ["0001_leads.sql", "0002_delivery_diagnostics.sql"].map(name => readFileSync(new URL("../server/migrations/" + name, import.meta.url), "utf8")).join("\n");
const origin = "https://example.github.io";
const time = new Date("2026-11-26T19:04:00Z").getTime();
const valid = { name: " O‘tkir   Тест ", phone1: "+998 (99) 000-00-01", phone2: "", portions: 10, company: "QA\nDemo", locale: "ru", website: "" };

function d1(sqlite) {
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      function bind(...args) {
        return {
          bind,
          first: async () => statement.get(...args) ?? null,
          all: async () => ({ results: statement.all(...args) }),
          run: async () => statement.run(...args),
        };
      }
      return bind();
    },
    batch: async queries => Promise.all(queries.map(query => query.run())),
  };
}

function setup(t, fetchTelegram, database) {
  const sqlite = new DatabaseSync(database ?? ":memory:");
  sqlite.exec(schema);
  t.after(() => sqlite.close());
  const env = {
    ALLOWED_ORIGINS: origin,
    TELEGRAM_BOT_TOKEN: "FAKE_TOKEN",
    TELEGRAM_CHAT_ID: "-12345",
    LEADS_HASH_KEY: "DISPOSABLE_TEST_ONLY",
    LEAD_RETENTION_DAYS: "30",
    DB: d1(sqlite),
  };
  let clock = time;
  const worker = createWorker({ now: () => clock, fetchTelegram });
  function request(input = {}, options = {}) {
    const headers = {
      origin,
      "content-type": "application/json",
      "CF-Connecting-IP": "192.0.2.50",
      ...options.headers,
    };
    const method = options.method ?? "POST";
    const body = ["POST", "PUT"].includes(method) ? options.raw ?? JSON.stringify({ ...valid, clientRequestId: crypto.randomUUID(), ...input }) : undefined;
    return new Request(`https://api.example.test${options.path ?? "/api/leads"}`, { method, headers, body });
  }
  return {
    env, sqlite, request,
    call: (input, options) => worker.fetch(request(input, options), env, options?.ctx),
    scheduled: () => worker.scheduled({}, env),
    advance: ms => { clock += ms; },
  };
}

const success = () => Response.json({ ok: true, result: { message_id: 314 } });

test("cross-origin preflight, exact origin matching, method, content type and body bounds", async t => {
  const app = setup(t, () => assert.fail("Telegram must not be called"));
  const options = await app.call({}, { method: "OPTIONS", headers: { "Access-Control-Request-Method": "POST" } });
  assert.equal(options.status, 204);
  assert.equal(options.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(options.headers.get("Access-Control-Allow-Headers"), "Content-Type");
  const foreign = await app.call({}, { headers: { origin: origin + ".invalid" } });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal((await app.call({}, { headers: { origin: origin + "/tayyor-obed/" } })).status, 403);
  assert.equal((await app.call({}, { method: "GET" })).status, 405);
  assert.equal((await app.call({}, { path: "/api/other" })).status, 404);
  assert.equal((await app.call({}, { headers: { "content-type": "text/plain" } })).status, 415);
  assert.equal((await app.call({}, { raw: '"' + "€".repeat(2900) + '"' })).status, 413);
  assert.equal((await app.call({}, { raw: "{invalid" })).status, 400);
  assert.equal((await app.call({}, { raw: "[]" })).status, 400);
});

test("invalid fields, spam and incomplete configuration create no entries", async t => {
  const app = setup(t, () => assert.fail("Telegram must not be called"));
  const invalid = await app.call({ name: "x2", phone2: "+99899", portions: "3.5", locale: "uz" });
  assert.equal(invalid.status, 422);
  assert.deepEqual((await invalid.json()).errorCodes, {
    name: "nameDigits", phone2: "phone2Invalid", portions: "portionsInteger",
  });
  assert.equal((await app.call({ clientRequestId: "bad" })).status, 400);
  assert.equal((await app.call({ website: "anything" })).status, 400);
  app.env.TELEGRAM_BOT_TOKEN = "";
  assert.equal((await app.call()).status, 503);
  assert.equal(app.sqlite.prepare("SELECT count(*) AS count FROM leads").get().count, 0);
});

test("concurrent submissions acquire a single lease, exact message and persisted receipt", async t => {
  let release, started;
  const sendStarted = new Promise(resolve => { started = resolve; });
  const sendFinished = new Promise(resolve => { release = resolve; });
  let sends = 0;
  const app = setup(t, async (url, init) => {
    sends++;
    assert.match(url, /^https:\/\/api\.telegram\.org\/botFAKE_TOKEN\/sendMessage$/);
    const payload = JSON.parse(init.body);
    assert.equal(payload.chat_id, "-12345");
    assert.equal(payload.parse_mode, undefined);
    assert.equal(payload.text, [
      "27.11.2026|00:04", "ИМЯ - O‘tkir Тест", "НОМЕР 1 - +998 99 000-00-01",
      "НОМЕР 2 - —", "СКОЛЬКО ПОРЦИЙ - 10", "Название компании/если есть - QA Demo",
    ].join("\n"));
    started();
    await sendFinished;
    return success();
  });
  const clientRequestId = crypto.randomUUID();
  const background = [];
  const first = app.call({ clientRequestId }, { ctx: { waitUntil: delivery => background.push(delivery) } });
  await sendStarted;
  assert.equal(background.length, 1);
  const concurrent = await app.call({ clientRequestId, locale: "uz" });
  assert.equal(concurrent.status, 202);
  assert.equal((await concurrent.json()).delivery, "pending");
  release();
  await background[0];
  const result = await first;
  assert.equal(result.status, 200);
  const receipt = await result.json();
  assert.equal(receipt.delivery, "delivered");
  assert.deepEqual(await (await app.call({ clientRequestId, locale: "uz" })).json(), receipt);
  assert.equal(sends, 1);
  assert.equal(app.sqlite.prepare("SELECT telegram_message_id FROM leads").get().telegram_message_id, 314);
  assert.equal((await app.call({ clientRequestId, company: "other" })).status, 409);
});

test("a Telegram flood rejection is saved and retried using the cron trigger after retry_after", async t => {
  let sends = 0;
  const app = setup(t, () => ++sends === 1
    ? Response.json({ ok: false, error_code: 429, parameters: { retry_after: 60 } }, { status: 429 })
    : success());
  const clientRequestId = crypto.randomUUID();
  assert.equal((await app.call({ clientRequestId })).status, 202);
  await app.scheduled();
  assert.equal(sends, 1);
  app.advance(60_000);
  await app.scheduled();
  assert.equal((await (await app.call({ clientRequestId })).json()).delivery, "delivered");
  assert.equal(sends, 2);
});

test("network, timeouts and invalid Telegram responses never create a false success or a silent retry", async t => {
  let sends = 0;
  const app = setup(t, () => {
    sends++;
    if (sends === 1) throw new DOMException("timeout", "TimeoutError");
    return new Response("gateway error", { status: 502 });
  });
  for (let i = 0; i < 2; i++) {
    const clientRequestId = crypto.randomUUID();
    const response = await app.call({ clientRequestId });
    const body = await response.json();
    assert.equal(response.status, 202);
    assert.deepEqual(body, { ok: false, errorCode: "deliveryNeedsReview", delivery: "uncertain" });
    app.advance(5 * 60_000);
    await app.scheduled();
    assert.deepEqual(await (await app.call({ clientRequestId })).json(), body);
  }
  assert.equal(sends, 2);
});

test("definite Telegram rejection is visible and expired leases never resend automatically", async t => {
  let sends = 0;
  const app = setup(t, () => {
    sends++;
    return Response.json({ ok: false, error_code: 403 }, { status: 403 });
  });
  const clientRequestId = crypto.randomUUID();
  const response = await app.call({ clientRequestId });
  assert.equal(response.status, 202);
  assert.equal((await response.json()).delivery, "failed");
  app.sqlite.prepare("UPDATE leads SET status = 'sending', lease_until = ?").run(time - 1);
  await app.scheduled();
  assert.equal((await (await app.call({ clientRequestId })).json()).delivery, "uncertain");
  assert.equal(sends, 1);
});

test("a new Worker instance preserves idempotency and cleans up data after retention", async t => {
  const folder = mkdtempSync(join(tmpdir(), "tayyor-test-"));
  const database = join(folder, "leads.sqlite");
  const app = setup(t, success, database);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const clientRequestId = crypto.randomUUID();
  const first = await (await app.call({ clientRequestId })).json();
  const reopened = new DatabaseSync(database);
  try {
    app.env.DB = d1(reopened);
    const restarted = createWorker({ now: () => time + 86_400_000, fetchTelegram: () => assert.fail("Already delivered") });
    const duplicate = await restarted.fetch(app.request({ clientRequestId }), app.env);
    assert.deepEqual(await duplicate.json(), first);
  } finally {
    reopened.close();
    app.env.DB = d1(app.sqlite);
  }
  app.advance(31 * 86_400_000);
  await app.scheduled();
  assert.equal(app.sqlite.prepare("SELECT count(*) AS count FROM leads").get().count, 0);
  assert.equal(app.sqlite.prepare("SELECT count(*) AS count FROM rate_windows").get().count, 0);
});

test("the rate limit uses a hashed IP, leaves existing submissions retriable and resets by window", async t => {
  const app = setup(t, success);
  const clientRequestId = crypto.randomUUID();
  assert.equal((await app.call({ clientRequestId })).status, 200);
  for (let i = 0; i < 11; i++) assert.equal((await app.call()).status, 200);
  assert.equal((await app.call()).status, 429);
  assert.equal((await app.call({ clientRequestId })).status, 200);
  assert.equal((await app.call({}, { headers: { "CF-Connecting-IP": "192.0.2.51" } })).status, 200);
  const rateTable = JSON.stringify(app.sqlite.prepare("SELECT bucket FROM rate_windows").all());
  assert.doesNotMatch(rateTable, /192\.0\.2/);
  app.advance(600_000);
  assert.equal((await app.call()).status, 200);
});
