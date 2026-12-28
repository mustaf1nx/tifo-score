import type { PoolClient } from "pg";

// Use the same account lock as gift purchases. Check in integer hundredths.
export async function canDebit(client: PoolClient, userId: number, amount: number) {
  const user = await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId]);
  if (!user.rowCount) return false;
  if (amount <= 0) return true;
  const { rows } = await client.query(
    "SELECT COALESCE(SUM(points),0) AS balance FROM point_ledger WHERE user_id=$1 AND voided_at IS NULL",
    [userId]
  );
  return Math.round(Number(rows[0].balance)*100) >= Math.round(amount*100);
}
export const spentMessage = "Недостаточно Tifo Coins для списания. Изменения не сохранены. Проверьте покупки и обратитесь к владельцу.";
