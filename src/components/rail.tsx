"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, Logo } from "./icons";

const PLACES = [
  { href: "/overview", also: "/sites", label: "Street", icon: "street" },
  { href: "/incidents", label: "Incidents", icon: "incident" },
  { href: "/alerts", label: "Alerts", icon: "bell" },
  { href: "/status-page", label: "Status page", icon: "page" },
] as const;

export function Rail({ logOut }: { logOut: () => Promise<void> }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="z-40 flex items-center max-md:fixed max-md:inset-x-3 max-md:bottom-3 max-md:rounded-full max-md:bg-card max-md:px-2 max-md:py-1.5 max-md:shadow-xl md:sticky md:top-0 md:h-dvh md:w-24 md:flex-col md:py-6">
      <Link href="/overview" aria-label="Lamplighter" className="mb-8 max-md:hidden"><Logo /></Link>
      <ul className="flex flex-1 justify-around md:flex-col md:justify-start md:gap-2">
        {PLACES.map((p) => {
          const on = path.startsWith(p.href) || ("also" in p && path.startsWith(p.also));
          return (
            <li key={p.href} className="max-md:min-w-0 max-md:flex-1">
              <Link href={p.href} aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-1 rounded-3xl py-2.5 text-[11px] whitespace-nowrap md:w-20 md:text-xs transition-colors ${on ? "bg-white font-medium text-ink max-md:bg-air" : "text-soft hover:text-ink"}`}>
                <Icon name={p.icon} />{p.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={logOut}><button className="flex flex-col items-center gap-1 px-2.5 py-2 text-[11px] whitespace-nowrap text-soft md:text-xs hover:text-ink"><Icon name="out" />Log out</button></form>
    </nav>
  );
}
