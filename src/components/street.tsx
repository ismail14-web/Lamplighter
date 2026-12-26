import Link from "next/link";
import { Lamp } from "./lamp";
import { StateChip, type Look } from "./state";

export type StreetLamp = { id: string; name: string; look: Look; ms: number | null; slowMs: number; recent: [boolean, number][]; hint?: string };

/** Rooftops behind the lamps, drawn once and stretched along the horizon. */
function Rooftops() {
  return (
    <svg className="absolute inset-x-0 bottom-0 h-28 w-full" viewBox="0 0 1200 112" preserveAspectRatio="xMidYMax slice" fill="none" stroke="#fff" strokeOpacity="0.28" aria-hidden>
      <path d="M0 74h70V52h16v-8h8v8h16v22h60V40q26-34 52 0v34h70V60h40V44h44v30h84V26h6v-8h26v8h6v48h70V56h90v18h50V46q20-26 40 0v28h84V58h46v16h70V30h5v-9h24v9h5v44h66V52h70v22h118" />
    </svg>
  );
}

export function Street({ lamps, linked = true }: { lamps: StreetLamp[]; linked?: boolean }) {
  return (
    <div className="street on-dusk relative flex overflow-x-auto">
      <div className="relative flex min-w-full flex-1 flex-col">
        <div className="pointer-events-none absolute inset-x-0 bottom-[104px]"><Rooftops /></div>
        <div className="absolute inset-x-0 bottom-0 h-[104px] bg-night" />
        <ul className="relative flex flex-1 justify-around">
          {lamps.map((l) => {
            const body = (
              <>
                <span className="block px-2 pt-4 transition-transform duration-500 group-hover:-translate-y-1"><Lamp look={l.look} recent={l.recent} slowMs={l.slowMs} className="mx-auto w-40" /></span>
                <span className="flex h-[104px] flex-col items-center gap-2 px-3 pt-3.5 text-center">
                  <span className="max-w-[11rem] truncate text-[15px] font-medium underline-offset-4 group-hover:underline">{l.name}</span>
                  <span className="flex items-center gap-2 text-sm tabular-nums">
                    <StateChip look={l.look} onDusk />
                    {l.hint ? <span className="text-glow">{l.hint}</span> : l.ms !== null && (l.look === "up" || l.look === "slow") && <span className="text-white/80">{l.ms} ms</span>}
                  </span>
                </span>
              </>
            );
            return (
              <li key={l.id} className="min-w-44 flex-1">
                {linked ? <Link href={`/sites/${l.id}`} className="group block text-white -outline-offset-4">{body}</Link> : <div className="text-white">{body}</div>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
