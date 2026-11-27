import { formatApplication, validateApplication } from "../lib/application.ts";
import { deliverLead, drainOutbox, getLead, queueLead, takeRateBudget } from "./outbox.mjs";

const MAX_BODY_BYTES = 8_192;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const encoder = new TextEncoder();

function isConfigured(env) {
  const retention = Number(env.LEAD_RETENTION_DAYS);
  return env.DB && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID && env.LEADS_HASH_KEY
    && Number.isInteger(retention) && retention >= 1 && retention <= 365;
}

async function digest(key, context, value) {
  const hmac = await crypto.subtle.importKey(
    "raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const bytes = await crypto.subtle.sign("HMAC", hmac, encoder.encode(`${context}:${value}`));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function boundedJson(request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError();
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

function containsOrigin(env, origin) {
  const origins = (env.ALLOWED_ORIGINS ?? "").split(",").map(item => item.trim());
  return origin !== null && origin !== "null" && origins.includes(origin);
}

export function createWorker({ now = Date.now, fetchTelegram } = {}) {
  return {
    async fetch(request, env, ctx) {
      const origin = request.headers.get("origin");
      const allowed = containsOrigin(env, origin);
      const headers = new Headers({
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Vary": "Origin",
      });
      if (allowed) headers.set("Access-Control-Allow-Origin", origin);
      const reply = (body, status) => Response.json(body, { status, headers });
      const fail = (errorCode, status, extra = {}) => reply({ ok: false, errorCode, ...extra }, status);

      if (new URL(request.url).pathname !== "/api/leads") return fail("serviceUnavailable", 404);
      if (!allowed) return fail("originMismatch", 403);
      if (request.method === "OPTIONS") {
        if (request.headers.get("access-control-request-method") !== "POST") return fail("contentType", 405);
        headers.set("Access-Control-Allow-Methods", "POST");
        headers.set("Access-Control-Allow-Headers", "Content-Type");
        headers.set("Access-Control-Max-Age", "600");
        return new Response(null, { status: 204, headers });
      }
      if (request.method !== "POST") {
        headers.set("Allow", "POST, OPTIONS");
        return fail("contentType", 405);
      }
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return fail("contentType", 415);
      }
      if (!isConfigured(env)) return fail("serviceUnavailable", 503);

      let input;
      try {
        input = await boundedJson(request);
      } catch (error) {
        return error instanceof RangeError ? fail("bodyTooLarge", 413) : fail("bodyInvalid", 400);
      }
      if (!input || typeof input !== "object" || Array.isArray(input)) return fail("fieldsInvalid", 400);
      if (input.website != null && input.website !== "") return fail("contactRequired", 400);
      if (typeof input.clientRequestId !== "string" || !UUID.test(input.clientRequestId)) {
        return fail("requestIdInvalid", 400);
      }

      const validation = validateApplication(input, input.locale === "uz" ? "uz" : "ru");
      if (!validation.ok) return fail("fieldsMarked", 422, { errorCodes: validation.errorCodes });
      const id = input.clientRequestId.toLowerCase();
      let saved = false;
      try {
        const fingerprint = await digest(env.LEADS_HASH_KEY, "lead", JSON.stringify(validation.data));
        let lead = await getLead(env.DB, id);
        if (!lead) {
          const timestamp = now();
          const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
          const clientKey = await digest(env.LEADS_HASH_KEY, "client", address);
          if (!(await takeRateBudget(env.DB, clientKey, timestamp))) return fail("rateLimited", 429);
          const formatted = formatApplication(validation.data, new Date(timestamp));
          lead = await queueLead(env.DB, id, fingerprint, formatted, timestamp);
        }
        if (!lead) return fail("saveFailed", 503);
        if (lead.payload_digest !== fingerprint) return fail("conflict", 409);
        saved = true;
        if (lead.status === "pending" && lead.next_attempt_at <= now()) {
          const delivery = deliverLead(env, lead, now, fetchTelegram);
          // Preserve the Telegram result and D1 write even if the browser disconnects.
          ctx?.waitUntil(delivery.catch(() => undefined));
          lead = await delivery;
        }
        if (!lead || lead.status === "pending" || lead.status === "sending") {
          return fail("deliveryPending", 202, { delivery: "pending" });
        }
        if (lead.status !== "delivered") {
          return fail("deliveryNeedsReview", 202, { delivery: lead.status });
        }
        return reply({ ok: true, id, delivery: "delivered", formatted: lead.formatted }, 200);
      } catch {
        return saved
          ? fail("deliveryPending", 202, { delivery: "pending" })
          : fail("saveUnavailable", 503);
      }
    },

    async scheduled(_event, env) {
      if (isConfigured(env)) await drainOutbox(env, now, fetchTelegram);
    },
  };
}

export default createWorker();
