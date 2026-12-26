import type { CSSProperties } from "react";
export function matchTheme(images: Record<string, string> | undefined, matchId: number, clubId: number) {
  const src = images?.["match-bg-" + matchId] || images?.["club-bg-" + clubId];
  return src ? ({ "--match-photo": 'url("' + src + '")' } as CSSProperties) : undefined;
}
