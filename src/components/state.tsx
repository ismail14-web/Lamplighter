export type Look = "new" | "up" | "slow" | "down" | "paused";
export const lookOf = (m: { state: string; paused?: boolean }): Look => (m.paused ? "paused" : (m.state as Look));

const WORD: Record<Look, string> = { new: "First check…", up: "Up", slow: "Slow", down: "Down", paused: "Paused" };
const LIGHT: Record<Look, string> = {
  new: "bg-air text-soft",
  up: "bg-[#dcf0e8] text-lit",
  slow: "bg-[#fbeaca] text-slow",
  down: "bg-[#fadfd9] text-dark",
  paused: "bg-air text-soft",
};

/** Always a shape and a word, so colour never carries the meaning alone. */
export function StateChip({ look, onDusk = false }: { look: Look; onDusk?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium ${onDusk ? "bg-white/12 text-white" : LIGHT[look]}`}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        {look === "up" && <circle cx="5" cy="5" r="4.200" fill="currentColor" stroke="none" />}
        {look === "slow" && <><circle cx="5" cy="5" r="3.800" /><path d="M5 1.200a3.800 3.800 0 0 1 0 7.600z" fill="currentColor" stroke="none" /></>}
        {look === "down" && <path d="M1.500 1.500l7 7M8.500 1.500l-7 7" />}
        {look === "paused" && <path d="M3 1.500v7M7 1.500v7" />}
        {look === "new" && <circle cx="5" cy="5" r="3.800" strokeDasharray="2 2.400" />}
      </svg>
      {WORD[look]}
    </span>
  );
}
