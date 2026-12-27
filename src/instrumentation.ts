export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    !process.env.DATABASE_URL ||
    process.env.NEXT_PHASE === "phase-production-build"
  )
    return;
  const { syncUpcoming } = await import("./lib/mvpSync");
  const globalState = globalThis as typeof globalThis & { mvpTimer?: NodeJS.Timeout };
  if (globalState.mvpTimer) return;
  const tick = async () => {
    try {
      await syncUpcoming();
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
