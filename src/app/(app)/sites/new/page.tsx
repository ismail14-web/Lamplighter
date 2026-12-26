import type { Metadata } from "next";
import { SiteForm } from "@/components/site-form";
import { saveSite } from "@/server/actions";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { sitesOf } from "@/server/queries";

export const metadata: Metadata = { title: "Add a site" };

export default async function NewSite() {
  const user = await requireUser();
  const n = (await sitesOf(await getDb(), user.id)).length;
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-4xl sm:text-5xl">Add a lamp to your street</h1>
      <div className="card sm:p-8"><SiteForm action={saveSite.bind(null, null)} submit="Start watching" start={{ name: "", url: "", method: "GET", expect: "2xx", keyword: "", intervalS: "60", timeoutMs: "10000", slowMs: "1500", hue: String(n % 6), isPublic: "on" }} /></div>
    </div>
  );
}
