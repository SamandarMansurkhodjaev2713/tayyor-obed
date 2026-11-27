/** Retry only an explicit rejection that Telegram labels as rate limiting. */
export async function sendTelegram(env, text, fetchTelegram = (url, options) => fetch(url, options)) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetchTelegram(
      `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text,
          link_preview_options: { is_disabled: true },
        }),
        redirect: "manual",
        signal: controller.signal,
      },
    );
    const data = await response.json().catch(() => null);
    if (response.ok && data?.ok === true && Number.isSafeInteger(data.result?.message_id)) {
      return { status: "delivered", messageId: data.result.message_id };
    }
    if (data?.ok === false && data.error_code === 429) {
      const retryAfter = data.parameters?.retry_after;
      return {
        status: "pending",
        failureCode: "telegram_429",
        delay: Number.isSafeInteger(retryAfter) && retryAfter > 0 ? retryAfter * 1_000 : 60_000,
      };
    }
    if (data?.ok === false && [400, 401, 403, 404].includes(data.error_code)) {
      return { status: "failed", failureCode: `telegram_${data.error_code}` };
    }
    return { status: "uncertain", failureCode: `telegram_http_${response.status}` };
  } catch (error) {
    // Persist a fixed diagnostic code. Never include the error text, URL or payload.
    const timeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    const details = [
      [/illegal invocation/i, "invocation"],
      [/network connection lost/i, "network_lost"],
      [/resolve host|DNS/i, "dns"],
      [/access denied|blocked|not allowed/i, "blocked"],
      [/ssl|tls|certificate/i, "tls"],
      [/proxy|connect|socket/i, "connect"],
      [/redirect/i, "redirect"],
      [/not a function|not defined/i, "runtime"],
      [/invalid url|parse url/i, "url"],
    ];
    const failureCode = details.find(([pattern]) => pattern.test(error?.message))?.[1] ?? "transport";
    return { status: "uncertain", failureCode: timeout ? "timeout" : failureCode };
  } finally {
    clearTimeout(timer);
  }
}
