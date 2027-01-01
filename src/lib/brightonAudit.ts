import { query, queryAll, queryOne } from "./db";
import { getScoringSettings } from "./scoring";
import { getFinalScore } from "./footballServer";
import { calendarSnapshot } from "./calendarSnapshot";
import { calendarTeam } from "./calendar";
import { upcomingMatches } from "./upcoming";
import { getReport, target, telegram } from "./reportTelegram";

type Game = {
  id:number; status:string; home:string; away:string; competition:string; kickoff:string;
  h:number|null; a:number|null; scored_at:Date|null; name:string; calendar_team:number|null;
};
type Entry = {
  home_score:number|null; away_score:number|null; n:number; total:number; kind:string|null;
};

export function audit(entries:Entry[], h:number, a:number, exact:number, outcome:number) {
  let correct=0, winners=0, count=0, missing=0, extra=0, duplicates=0, wrong=0, actual=0;
  for (const e of entries) {
    let kind="", value=0;
    if (e.home_score !== null && e.away_score !== null) {
      count++;
      if (h===e.home_score && a===e.away_score) {
        correct++; kind="prediction_exact"; value=exact;
      } else if (Math.sign(h-a)===Math.sign(e.home_score-e.away_score)) {
        winners++; kind="prediction_outcome"; value=outcome;
      }
    }
    actual+=e.total;
    if (e.n>1) duplicates+=e.n-1;
    if (!kind && e.n) extra++;
    else if (kind && !e.n) missing++;
    else if (kind && (e.kind!==kind || Math.abs(value-e.total)>0.00001)) wrong++;
  }
  return [
    "Прогнозов " + count + " · точный счёт " + correct + " · только исход " + winners,
    "Начислено " + Number(actual.toFixed(2)) + " из " + Number((correct*exact+winners*outcome).toFixed(2)) + " Tifo Coins",
    missing+extra+duplicates+wrong ? "⚠ Пропуски " + missing + ", лишние " + extra + ", дубли " + duplicates + ", неверные " + wrong : "Расхождений по начислениям нет",
  ];
}

async function nextGame(games:Game[], current:Game) {
  const first=upcomingMatches(games)[0];
  const when=(date:string)=>new Date(date).toLocaleString("ru-RU",{timeZone:"Asia/Almaty",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  if (first) return (first.status==="live" || new Date(first.kickoff).getTime()>Date.now() ? "Главная" : "⚠ На главной старая игра") +
    " · " + first.home + " — " + first.away + ", " + when(first.kickoff) + " Алматы";
  const team=calendarTeam(current);
  const game=team && (await calendarSnapshot(team))?.games[0];
  return game ? "Календарь на главной · " + game.home + " — " + game.away + ", " +
    (game.timed ? when(game.date) + " Алматы" : game.date.slice(0,10) + " (время уточняется)") :
    "⚠ Следующая игра не найдена";
}

async function buildReport(games:Game[], m:Game) {
  const settings=await getScoringSettings();
  const entries=await queryAll<Entry>(`
    SELECT p.home_score,p.away_score,coalesce(l.n,0) n,coalesce(l.total,0) total,l.kind
    FROM (SELECT * FROM predictions WHERE match_id=$1) p FULL JOIN (
      SELECT user_id,count(*)::int n,sum(points)::float8 total,min(type) kind
      FROM point_ledger WHERE match_id=$1 AND voided_at IS NULL
        AND type IN ('prediction_exact','prediction_outcome') GROUP BY user_id
    ) l USING(user_id)`,[m.id]);
  const score=await getFinalScore(m).catch(()=>null);
  const h=m.h!, a=m.a!;
  return [
    "Tifo Score · Брайтон " + h + ":" + a + " Манчестер Юнайтед",
    !score ? "⚠ Не удалось сверить счёт с API-Football" : score.home===h && score.away===a ?
      "Счёт совпадает с API-Football" : "⚠ У поставщика " + score.home + ":" + score.away,
    ...audit(entries,h,a,settings.points_exact_score,settings.points_outcome),
    "Матч в результатах. Проверка данных главной для United of Almaty",
    await nextGame(games,m).catch(()=>"⚠ Не удалось проверить календарь"),
  ].join("\n");
}

let complete=false;
export async function runBrightonAudit() {
  if (complete || Date.now()<Date.parse("2027-01-02T14:15:00Z")) return;
  if (Date.now()>Date.parse("2027-01-10T00:00:00Z")) {
    await query("UPDATE match_reports SET bot_token=NULL,pairing=NULL,chat_id=NULL WHERE match_id=$1 AND (bot_token IS NOT NULL OR pairing IS NOT NULL OR chat_id IS NOT NULL)",[target]);
    complete=true;
    return;
  }
  const games=await queryAll<Game>(`SELECT m.id,m.status,m.home_team AS home,m.away_team AS away,
    m.tournament AS competition,m.kickoff_at AS kickoff,m.home_score h,m.away_score a,m.scored_at,c.name,c.calendar_team
    FROM matches m JOIN clubs c ON c.id=m.club_id ORDER BY m.kickoff_at,m.id`);
  const m=games.find(g=>g.id===target && g.home==="Брайтон" && g.away==="Манчестер Юнайтед");
  if (!m || Date.now()-new Date(m.kickoff).getTime()<105*60000) return;
  let r=await getReport();
  if (r?.sent_at) {complete=true;return;}
  const final=m.status==="finished" && m.h!=null && m.a!=null && m.scored_at;
  if (final && !r?.report) {
    const report=await buildReport(games,m);
    await query(`INSERT INTO match_reports(match_id,report) SELECT id,$2 FROM matches WHERE id=$1
      AND status='finished' AND home_score=$3 AND away_score=$4
      ON CONFLICT(match_id) DO UPDATE SET report=$2,retry_at=NULL WHERE match_reports.report IS NULL`,[target,report,m.h,m.a]);
    r=await getReport();
  }
  const token=r?.bot_token || process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!r?.chat_id || !token || !/^[1-9]\d+$/.test(r.chat_id) || r.sent_at) return;
  if (!r.report && (final || r.warning_at || Date.now()-new Date(m.kickoff).getTime()<180*60000)) return;
  const claimed=await queryOne(`UPDATE match_reports SET retry_at=now()+interval '10 minutes',attempts=attempts+1
    WHERE match_id=$1 AND sent_at IS NULL AND (retry_at IS NULL OR retry_at<=now())
    AND (report IS NOT NULL)=$2 AND ($2 OR warning_at IS NULL) RETURNING match_id`,[target,!!r.report]);
  if (!claimed) return;
  const sent=await telegram<{message_id:number}>(token,"sendMessage",{
    chat_id:r.chat_id,text:r.report || "Tifo Score · Брайтон — МЮ. Спустя 3 часа итог ещё не рассчитан. Проверка продолжается.",
  });
  if (!sent?.message_id) return;
  await query(r.report ?
    "UPDATE match_reports SET sent_at=now(),bot_token=NULL,chat_id=NULL,retry_at=NULL WHERE match_id=$1" :
    "UPDATE match_reports SET warning_at=now(),retry_at=NULL WHERE match_id=$1",[target]);
  if (r.report) complete=true;
}
