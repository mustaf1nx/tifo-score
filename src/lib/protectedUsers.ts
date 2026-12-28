import { runInTransaction } from "@/lib/db";

export async function deleteUnusedAccounts(ids: number[] | null, testsOnly: boolean) {
  return runInTransaction(async client => {
    const selected = await client.query(
      "SELECT id FROM users WHERE ($1::int[] IS NULL OR id=ANY($1)) AND (NOT $2 OR is_test IS TRUE) ORDER BY id FOR UPDATE",
      [ids, testsOnly]
    );
    const locked = selected.rows.map(u => u.id);
    if (!locked.length) return {deletedCount:0, skipped:0};
    const deleted = await client.query(`
      DELETE FROM users u WHERE u.id=ANY($1::int[])
        AND NOT EXISTS (SELECT 1 FROM gift_redemptions WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM point_ledger WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM predictions WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM checkins WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM match_rsvps WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM match_draws WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM vip_payments WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM quiz_submissions WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM motm_votes WHERE user_id=u.id)
        AND NOT EXISTS (SELECT 1 FROM partner_redemptions WHERE user_id=u.id)
      `, [locked]);
    const deletedCount = deleted.rowCount ?? 0;
    return {deletedCount, skipped:locked.length - deletedCount};
  });
}
