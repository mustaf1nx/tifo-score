export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    !process.env.DATABASE_URL ||
    process.env.NEXT_PHASE === "phase-production-build"
  )
    return;
  const { syncUpcoming } = await import("./lib/mvpSync");
  const { syncResults } = await import("./lib/resultSync");
  const { runBrightonAudit } = await import("./lib/brightonAudit");
  const globalState = globalThis as typeof globalThis & { mvpTimer?: NodeJS.Timeout; lastResultScan?: number };
  if (globalState.mvpTimer) return;
  const tick = async () => {
    try {
      await Promise.all([
        syncResults().then(() => { globalState.lastResultScan = Date.now(); }).catch(() => console.warn("Result sync unavailable")),
        syncUpcoming().catch(() => console.warn("MVP sync unavailable")),
      ]);
      await runBrightonAudit().catch(() => console.warn("Brighton audit pending"));
    } catch {
      console.warn("MVP scheduler unavailable");
    } finally {
      globalState.mvpTimer = setTimeout(tick, 60000);
      globalState.mvpTimer.unref();
    }
  };
  globalState.mvpTimer = setTimeout(tick, 5000);
  globalState.mvpTimer.unref();
}
