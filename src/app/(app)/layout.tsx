import Link from "next/link";
import { Live } from "@/components/live";
import { Rail } from "@/components/rail";
import { logOut } from "@/server/actions";
import { requireUser } from "@/server/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="mx-auto flex max-w-[1440px] max-md:flex-col">
      <Rail logOut={logOut} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:pr-8 md:pl-2 md:pb-12">
        {user.demo && (
          <p className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl bg-[#fbeaca] px-5 py-3 text-[15px]">
            This is your private demo with made-up sites. It disappears after a day.
            <Link href="/register" className="font-medium underline underline-offset-4">Create an account</Link>
          </p>
        )}
        {children}
      </main>
      <Live />
    </div>
  );
}
