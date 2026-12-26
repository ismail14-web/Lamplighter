import type { Look } from "./state";

type Beat = [ok: boolean, ms: number];
const RAYS = 48;
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * A site as a street lamp. Each ray is one check, clockwise with the newest
 * at the top: longer means slower, coral means it failed.
 */
export function Lamp({ look, recent, slowMs, post = true, className }: { look: Look; recent: Beat[]; slowMs: number; post?: boolean; className?: string }) {
  const lit = look === "up" || look === "slow";
  const blank = RAYS - recent.length;
  return (
    <svg viewBox={post ? "0 0 160 212" : "0 0 160 160"} className={className} aria-hidden fill="none" strokeLinecap="round">
      <defs>
        <radialGradient id={`glow-${look}`}>
          <stop offset="0" stopColor={look === "slow" ? "#ffb35c" : "#ffe2a3"} stopOpacity="0.95" />
          <stop offset="0.4" stopColor={look === "slow" ? "#ff9d4a" : "#ffc766"} stopOpacity="0.38" />
          <stop offset="1" stopColor="#ffc766" stopOpacity="0" />
        </radialGradient>
      </defs>
      {lit && <circle cx="80" cy="80" r="76" fill={`url(#glow-${look})`} className="breathe" />}
      {Array.from({ length: RAYS }, (_, i) => {
        const beat = recent[i - blank];
        const turn = ((i + 1) / RAYS) * 2 * Math.PI - Math.PI / 2;
        const [x, y] = [Math.cos(turn), Math.sin(turn)];
        const from = 40;
        if (!beat) return <circle key={i} cx={r2(80 + x * from)} cy={r2(80 + y * from)} r="0.8" fill="#fff" opacity="0.35" />;
        const to = from + (beat[0] ? 4 + 26 * Math.min(1, beat[1] / slowMs) : 22);
        return (
          <line key={i} x1={r2(80 + x * from)} y1={r2(80 + y * from)} x2={r2(80 + x * to)} y2={r2(80 + y * to)} stroke={beat[0] ? "#ffeec9" : "#ff8d78"} strokeWidth={beat[0] ? 1.6 : 2.4} opacity={r2(0.4 + (0.6 * i) / RAYS)} />
        );
      })}
      <g stroke={lit ? "#5a3a1a" : "#c9c8e6"} strokeWidth="1.4" strokeLinejoin="round">
        <path d="M80 50v6M71 66q9-17 18 0l5 14-8 17H74l-8-17z" fill={lit ? (look === "slow" ? "#ffbf70" : "#ffe5ad") : "#2a2d58"} />
        <path d="M71 66h18M66 80h28M80 58v39M74 97l-1 5h14l-1-5" />
      </g>
      {look === "down" && <circle cx="80" cy="84" r="5" fill="#ff8d78" className="gutter" />}
      {post && <path d="M80 102V212M74 112h12M75 120h10M73 212v-10q7-6 14 0v10" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.5" />}
    </svg>
  );
}
