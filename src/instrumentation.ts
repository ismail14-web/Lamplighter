export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.LAMPLIGHTER_ROUND !== "off") {
    const { startRound } = await import("./server/engine/scheduler");
    startRound();
  }
}
