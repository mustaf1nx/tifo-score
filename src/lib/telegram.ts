import { getScoringSettings } from "./scoring";

/**
 * Optional Telegram notification helper.
 * Works when TELEGRAM_BOT_TOKEN is set in env and chatId is configured in settings or TELEGRAM_CHAT_ID env.
 * Never throws so core app flows remain resilient even if Telegram is unreachable.
 */
export async function sendTelegramAlert(text: string): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { sent: false, reason: "TELEGRAM_BOT_TOKEN не задан" };
  }
  const settings = await getScoringSettings().catch(() => null);
  const chatId = settings?.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || "";
  if (!chatId) {
    return { sent: false, reason: "telegram_chat_id не указан" };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) {
      return { sent: false, reason: `HTTP ${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : "network error" };
  }
}
