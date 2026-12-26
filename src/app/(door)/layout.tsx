import Link from "next/link";
import { Lamp } from "@/components/lamp";
import { Logo } from "@/components/icons";

const RAYS = Array.from({ length: 48 }, (_, i): [boolean, number] => [true, 420 + 260 * Math.sin(i / 3) + ((i * 53) % 190)]);

export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh p-4 lg:grid-cols-2">
      <main className="mx-auto flex w-full max-w-sm flex-col justify-center py-10">
        <Link href="/" className="mb-10 flex w-fit items-center gap-3 text-lg font-medium"><Logo />Lamplighter</Link>
        {children}
      </main>
      <div className="sky flex items-end justify-center overflow-hidden rounded-card max-lg:hidden"><Lamp look="up" recent={RAYS} slowMs={1000} className="w-[min(62%,26rem)]" /></div>
    </div>
  );
}
