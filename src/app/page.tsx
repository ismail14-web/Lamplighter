import Link from "next/link";
import { Submit } from "@/components/form";
import { Logo } from "@/components/icons";
import { Street, type StreetLamp } from "@/components/street";
import { startDemo } from "@/server/actions";
import { currentUser } from "@/server/auth";

/** A drawing, not data: one lamp is out to show what that looks like. */
const PICTURE: StreetLamp[] = [["Café", 300], ["Bookshop", 420], ["Checkout", 200], ["Bookings", 520], ["Tide times", 340]].map(([name, base], k) => {
  const out = k === 2;
  return { id: String(k), name: String(name), look: out ? "down" : "up", ms: null, slowMs: 1000, recent: Array.from({ length: 48 }, (_, i): [boolean, number] => [!(out && i > 42), Number(base) + 170 * Math.sin(i / (3 + k)) + ((i * 37 + k * 11) % 160)]) };
});

const POINTS = [
  ["It looks twice", "One failed check is often a hiccup. Lamplighter looks again five seconds later and only raises the alarm if the site is really down."],
  ["It tells you where you are", "Outages and recoveries arrive in Discord, Slack or your own code. One message when a site goes down, one when it returns."],
  ["It keeps visitors informed", "Every account gets a public status page with 90 days of history and your own updates, so people don't have to ask."],
];

export default async function Home() {
  const user = await currentUser();
  return (
    <div className="p-3 sm:p-4">
      <div className="sky on-dusk overflow-hidden rounded-card">
        <header className="flex items-center justify-between px-5 py-5 sm:px-9">
          <span className="flex items-center gap-3 text-lg font-medium"><Logo />Lamplighter</span>
          <Link href={user ? "/overview" : "/login"} className="pill pill-ghost">{user ? "Open my street" : "Log in"}</Link>
        </header>
        <div className="px-5 pt-12 pb-10 sm:px-9 sm:pt-20">
          <h1 className="max-w-4xl text-5xl leading-[1.02] sm:text-7xl lg:text-8xl">Know when your site goes dark</h1>
          <p className="mt-6 max-w-lg text-lg text-white/90">Lamplighter visits your websites around the clock, tells you when one stops answering, and keeps your visitors informed.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <form action={startDemo}><Submit className="pill pill-glow" busy="Lighting the lamps…">Try the demo</Submit></form>
            {!user && <Link href="/register" className="pill pill-ghost">Create an account</Link>}
          </div>
        </div>
        <div aria-hidden><Street lamps={PICTURE} linked={false} /></div>
      </div>
      <section className="grid gap-x-10 gap-y-9 px-5 py-14 sm:px-9 lg:grid-cols-3">
        {POINTS.map(([title, text]) => <div key={title}><h2 className="text-3xl">{title}</h2><p className="mt-3 max-w-md text-soft">{text}</p></div>)}
      </section>
    </div>
  );
}
