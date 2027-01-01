import { randomBytes } from "node:crypto";
import { isAdminAuthenticated } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { getReport, target, telegram } from "@/lib/reportTelegram";

const fail = (error: string) => Response.json({ error }, { status: 400 });
const envToken = () => process.env.TELEGRAM_BOT_TOKEN?.trim();

export async function GET() {
  if (!(await isAdminAuthenticated())) return new Response(null, {status:403});
  const r = await getReport();
  const token = r?.bot_token || envToken();
  const bot = token && !r?.chat_id ? await telegram<{username:string}>(token, "getMe") : null;
  return Response.json({
    bot: bot?.username ?? r?.bot_name ?? null,
    expired: Date.now()>Date.parse("2027-01-10T00:00:00Z"), configured: !!token, valid: !!bot || !!r?.chat_id, linked: !!r?.chat_id,
    sent: !!r?.sent_at, report: r?.report ?? null,
    link: r?.pairing && r.expires_at && r.expires_at.getTime() > Date.now()
      ? "https://t.me/" + r.bot_name + "?start=" + r.pairing : null,
  }, {headers:{"Cache-Control":"private, no-store"}});
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) return new Response(null, {status:403});
  if (!req.headers.get("content-type")?.startsWith("application/json")) return new Response(null,{status:415});
  if (Date.now() > Date.parse("2027-01-10T00:00:00Z")) return fail("Период проверки завершён");
  const data = await req.json().catch(() => null);
  const r = await getReport();
  if (r?.sent_at) return fail("Отчёт уже отправлен");
  if (data?.action === "link") {
    const entered = typeof data.token === "string" ? data.token.trim() : "";
    const token = entered || r?.bot_token || envToken();
    const bot = token && await telegram<{username:string}>(token,"getMe");
    if (!token || !bot || !bot.username) return fail("Бот не ответил. Проверьте токен.");
    const hook = await telegram<{url:string}>(token,"getWebhookInfo");
    if (!hook || hook.url) return fail("Не удалось открыть привязку. Используйте отдельного бота без webhook.");
    const pairing = randomBytes(24).toString("hex");
    const saved = await queryOne(`INSERT INTO match_reports(match_id,bot_name,bot_token,pairing,expires_at)
      SELECT id,$2,$3,$4,now()+interval '20 minutes' FROM matches
      WHERE id=$1 AND home_team='Брайтон' AND away_team='Манчестер Юнайтед'
      ON CONFLICT(match_id) DO UPDATE SET bot_name=$2,bot_token=$3,pairing=$4,
      expires_at=excluded.expires_at WHERE match_reports.chat_id IS NULL AND match_reports.sent_at IS NULL
      RETURNING match_id`,[target,bot.username,entered || r?.bot_token || null,pairing]);
    return saved ? Response.json({ok:true}) : fail("Матч не найден или чат уже привязан");
  }
  if (data?.action !== "confirm" || !r?.pairing || !r.expires_at || r.expires_at.getTime() <= Date.now())
    return fail("Откройте новую ссылку для привязки");
  const token = r.bot_token || envToken();
  type Update = {message?:{chat:{type:string;id:number};from?:{id:number};text?:string}};
  const updates = token && await telegram<Update[]>(token,"getUpdates",{timeout:0,limit:100});
  if (!updates) return fail("Не удалось получить подтверждение от бота");
  const ids = new Set(updates.flatMap(({message:m}) =>
    m && m.chat.type === "private" && m.chat.id > 0 && m.from?.id === m.chat.id &&
    m.text === "/start " + r.pairing ? [m.chat.id] : []));
  if (ids.size !== 1) return fail("Откройте ссылку в своём Telegram и нажмите «Старт», затем подтвердите ещё раз.");
  const saved = await query("UPDATE match_reports SET chat_id=$1,pairing=NULL,expires_at=NULL,retry_at=NULL WHERE match_id=$2 AND pairing=$3 AND expires_at>now()",[String([...ids][0]),target,r.pairing]);
  return saved.rowCount ? Response.json({ok:true}) : fail("Ссылка устарела");
}
