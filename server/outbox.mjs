import { sendTelegram } from "./telegram.mjs";

const LEASE_MS = 60_000;
const MAX_ATTEMPTS = 8;
export const RATE_WINDOW_MS = 600_000;

export const getLead = (db, id) =>
  db.prepare("SELECT * FROM leads WHERE client_request_id = ?").bind(id).first();

export async function queueLead(db, id, digest, formatted, now) {
  const inserted = await db.prepare(`
    INSERT INTO leads (client_request_id, payload_digest, formatted, created_at, next_attempt_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT (client_request_id) DO NOTHING RETURNING *
  `).bind(id, digest, formatted, now, now).first();
  return inserted ?? getLead(db, id);
}

export async function deliverLead(env, lead, now, fetchTelegram) {
  const leased = await env.DB.prepare(`
    UPDATE leads SET status = 'sending', attempts = attempts + 1, lease_until = ?
    WHERE client_request_id = ? AND status = 'pending' AND next_attempt_at <= ? AND payload_digest = ?
    RETURNING *
  `).bind(now() + LEASE_MS, lead.client_request_id, now(), lead.payload_digest).first();
  if (!leased) return getLead(env.DB, lead.client_request_id);

  const result = await sendTelegram(env, leased.formatted, fetchTelegram);
  const completedAt = now();
  const terminal = result.status === "pending" && leased.attempts >= MAX_ATTEMPTS ? "failed" : result.status;
  return env.DB.prepare(`
    UPDATE leads SET status = ?, next_attempt_at = ?, lease_until = NULL,
      telegram_message_id = ?, delivered_at = ?, failure_code = ?
    WHERE client_request_id = ? AND status = 'sending' AND lease_until = ?
    RETURNING *
  `).bind(
    terminal,
    terminal === "pending" ? completedAt + Math.max(1_000, result.delay) : completedAt,
    result.messageId ?? null,
    terminal === "delivered" ? completedAt : null,
    result.failureCode ?? null,
    leased.client_request_id,
    leased.lease_until,
  ).first();
}

export async function drainOutbox(env, now, fetchTelegram) {
  const timestamp = now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM leads WHERE created_at < ?")
      .bind(timestamp - Number(env.LEAD_RETENTION_DAYS) * 86_400_000),
    env.DB.prepare("DELETE FROM rate_windows WHERE window_start < ?").bind(timestamp - RATE_WINDOW_MS),
    env.DB.prepare("UPDATE leads SET status = 'uncertain', lease_until = NULL, failure_code = 'lease_expired' WHERE status = 'sending' AND lease_until <= ?")
      .bind(timestamp),
  ]);
  const due = await env.DB.prepare(`
    SELECT * FROM leads WHERE status = 'pending' AND next_attempt_at <= ?
    ORDER BY next_attempt_at, created_at LIMIT 10
  `).bind(timestamp).all();
  for (const lead of due.results) await deliverLead(env, lead, now, fetchTelegram);
}

function takeRateSlot(db, key, windowStart, limit) {
  return db.prepare(`
    INSERT INTO rate_windows (bucket, window_start, count) VALUES (?, ?, 1)
    ON CONFLICT (bucket, window_start) DO UPDATE SET count = count + 1 WHERE count < ?
    RETURNING count
  `).bind(key, windowStart, limit).first();
}

export async function takeRateBudget(db, clientKey, now) {
  const windowStart = Math.floor(now / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const clientSlot = await takeRateSlot(db, clientKey, windowStart, 12);
  return clientSlot && takeRateSlot(db, "all", windowStart, 240);
}
