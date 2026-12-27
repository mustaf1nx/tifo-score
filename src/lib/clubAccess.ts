import { getCurrentAdmin, type AdminRecord } from "./auth";
import { queryOne } from "./db";

const scopes = {
  match: "SELECT club_id FROM matches WHERE id=$1",
  checkin:
    "SELECT m.club_id FROM checkins c JOIN matches m ON m.id=c.match_id JOIN club_memberships cm ON cm.club_id=m.club_id AND cm.user_id=c.user_id WHERE c.id=$1",
  quiz: "SELECT club_id FROM quizzes WHERE id=$1",
};

export async function canManage(
  kind: keyof typeof scopes | "club",
  id: number,
  admin?: AdminRecord | null,
) {
  const actor = admin === undefined ? await getCurrentAdmin() : admin;
  if (actor?.role === "owner") return true;
  if (actor?.role !== "club" || !actor.club_id || !Number.isSafeInteger(id) || id < 1 || id > 2147483647)
    return false;
  if (kind === "club") return actor.club_id === id;
  const row = await queryOne<{ club_id: number | null }>(scopes[kind], [id]);
  return row?.club_id === actor.club_id;
}
