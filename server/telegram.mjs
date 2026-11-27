/** Only retry explicit rejections. An ambiguous outcome may already be in the chat. */
export async function sendTelegram(env, text, fetchTelegram = fetch) {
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
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
      },
    );
    const data = await response.json();
    if (response.ok && data?.ok === true && Number.isSafeInteger(data.result?.message_id)) {
      return { status: "delivered", messageId: data.result.message_id };
    }
    if (data?.ok === false && data.error_code === 429) {
      const retryAfter = data.parameters?.retry_after;
      return {
        status: "pending",
        delay: Number.isSafeInteger(retryAfter) && retryAfter > 0 ? retryAfter * 1_000 : 60_000,
      };
    }
    if (data?.ok === false && [400, 401, 403, 404].includes(data.error_code)) {
      return { status: "failed" };
    }
  } catch {
    // Never log a URL, token, payload or response from Telegram.
  }
  return { status: "uncertain" };
}
