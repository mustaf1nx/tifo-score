import { queryAll } from "./db";
import type { FixtureKey } from "./football";
import { getFinalScore } from "./footballServer";
import { settleMatchScore } from "./scoring";

export async function syncResults() {
  const matches = await queryAll<FixtureKey & { id: number }>(
    `SELECT id, home_team AS home, away_team AS away, tournament AS competition, kickoff_at AS kickoff
     FROM matches WHERE status IN ('scheduled','live') AND scored_at IS NULL
       AND kickoff_at BETWEEN now() - interval '7 days' AND now() - interval '105 minutes'
     ORDER BY kickoff_at DESC`,
  );
  for (const match of matches) {
    try {
      const score = await getFinalScore(match);
      if (score) await settleMatchScore(match.id, score.home, score.away, "api-football", match);
    } catch {
      console.warn("Result sync pending", match.id);
    }
  }
}
