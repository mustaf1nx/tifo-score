// Embedded in both queries so a new result and its credits share one snapshot.
// Include live status and MVP availability even when the member won no points.
export const memberRevision = `concat_ws('/',
  (SELECT hashtextextended(string_agg(concat_ws(':',m.id,m.status,m.kickoff_at,m.scored_at,
       p.is_open,p.lineup_ready), ',' ORDER BY m.id), 0)
     FROM matches m LEFT JOIN motm_polls p ON p.match_id=m.id),
  (SELECT concat_ws(':', count(*), max(id)) FROM point_ledger
     WHERE user_id=$1 AND voided_at IS NULL))`;
