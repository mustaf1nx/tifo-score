import { queryOne } from "./db";

export const target = 3;
export type Report = {
  match_id: number;
  bot_token: string | null;
  bot_name: string | null;
  chat_id: string | null;
  pairing: string | null;
  expires_at: Date | null;
  report: string | null;
  sent_at: Date | null;
  warning_at: Date | null;
};

export async function getReport() {
  return queryOne<Report>(`SELECT r.* FROM match_reports r JOIN matches m ON m.id=r.match_id
    WHERE m.id=$1 AND m.home_team='Брайтон' AND m.away_team='Манчестер Юнайтед'`, [target]);
}

export async function telegram<T>(token: string, method: string, data = {}): Promise<T | null> {
  if (!/^\d+:[\w-]{25,100}$/.test(token)) return null;
  try {
    const res = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
    const body = await res.json();
    return res.ok && body.ok ? body.result : null;
  } catch {
    return null; // URLs contain the token and must never be logged.
  }
}
