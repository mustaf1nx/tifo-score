import { queryAll, queryOne, runInTransaction } from "./db";
import { calendarTeam, teams } from "./calendar";
import { lookup, type FixtureKey } from "./football";
import { getLineups, team } from "./footballServer";

type Match = FixtureKey & {
  id: number;
  name: string;
  calendar_team: number | null;
  status: string;
  scored_at: Date | null;
  club_id: number;
};
const selectMatch = `SELECT m.id,m.home_team AS home,m.away_team AS away,m.tournament AS competition,
m.kickoff_at AS kickoff,m.status,m.scored_at,m.club_id,c.name,c.calendar_team
FROM matches m JOIN clubs c ON c.id=m.club_id WHERE m.id=$1`;
function clubSide(m: Match) {
  const name = teams[calendarTeam(m)];
  if (!name) return -1;
  const sides = [m.home, m.away].map((v) => team(v) === team(name));
  return sides[0] === sides[1] ? -1 : sides.indexOf(true);
}

export async function syncMvp(id: number, manual = false, finishedAt?: Date) {
  const m = await queryOne<Match>(selectMatch, [id]);
  if (!m) return "Матч не найден";
  if (new Date(m.kickoff).getTime() > Date.now() + 75 * 60000)
    return "Проверка начнётся за 75 минут до матча";
  if (!lookup(m)) return "Для этого турнира доступен ручной список";
  const side = clubSide(m);
  const lineup = await getLineups(
    m,
    finishedAt ?? (m.status === "finished" && m.scored_at ? new Date(m.scored_at) : undefined),
  );
  if (side < 0) return "Проверьте команду в настройках сообщества";
  if (!lineup) return "Состав пока недоступен. Можно указать игроков вручную.";
  const squad = lineup.teams[side];
  const ready = !!lineup.final && !!lineup.complete;
  const players = [...squad.starters, ...squad.bench.filter((p) => p.played)];
  const names = players.map((p) => (p.number != null ? "№" + p.number + " · " + p.name : p.name));
  if (names.length < 11 || new Set(names).size !== names.length)
    return "Проверьте список игроков вручную";
  return runInTransaction(async (client) => {
    const current = (await client.query<Match>(selectMatch + " FOR UPDATE OF m FOR SHARE OF c", [id]))
      .rows[0];
    if (
      !current ||
      current.club_id !== m.club_id ||
      clubSide(current) !== side ||
      current.home !== m.home ||
      current.away !== m.away ||
      current.competition !== m.competition ||
      +new Date(current.kickoff) !== +new Date(m.kickoff)
    )
      return "Данные матча изменились";
    const old = (
      await client.query(
        "SELECT id,from_lineup,lineup_ready FROM motm_polls WHERE match_id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (old) {
      if (!old.from_lineup && !manual) return "Сохранён ручной список";
      if ((await client.query("SELECT 1 FROM motm_votes WHERE poll_id=$1 LIMIT 1", [old.id])).rowCount)
        return "Уже есть голоса. Список сохранён без изменений.";
      if (!ready && current.status === "finished" && old.lineup_ready)
        return "Ждём подтверждения итогового состава";
    }
    await client.query(
      `INSERT INTO motm_polls(match_id,candidates_json,from_lineup,lineup_ready)
 VALUES ($1,$2,true,$3) ON CONFLICT(match_id) DO UPDATE SET candidates_json=excluded.candidates_json,
 from_lineup=true,lineup_ready=excluded.lineup_ready
 WHERE (motm_polls.candidates_json,motm_polls.from_lineup,motm_polls.lineup_ready) IS DISTINCT FROM (excluded.candidates_json,true,excluded.lineup_ready)`,
      [id, JSON.stringify(names), ready],
    );
    return ready ? "Итоговый состав загружен" : "Состав загружен. Ждём итоговых данных.";
  });
}

export async function syncUpcoming() {
  const rows = await queryAll<{
    id: number;
  }>(`SELECT m.id FROM matches m LEFT JOIN motm_polls p ON p.match_id=m.id
 WHERE m.kickoff_at BETWEEN now()-interval '4 hours' AND now()+interval '75 minutes'
 AND (m.status<>'finished' OR m.scored_at>now()-interval '30 minutes' OR (p.from_lineup AND NOT p.lineup_ready))
 AND NOT coalesce(p.from_lineup AND p.lineup_ready,false)
 ORDER BY m.kickoff_at`);
  for (const row of rows) await syncMvp(row.id).catch(() => console.warn("MVP sync pending", row.id));
}
