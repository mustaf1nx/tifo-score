// Input is ordered by kickoff and then by id, as in /api/me.
export function upcomingMatches<T extends { status: string }>(matches: T[]) {
  return matches.filter(m => m.status !== "finished")
    .sort((a, b) => Number(b.status === "live") - Number(a.status === "live"));
}
