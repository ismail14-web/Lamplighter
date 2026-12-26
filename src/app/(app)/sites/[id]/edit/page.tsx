import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Sure } from "@/components/form";
import { Icon } from "@/components/icons";
import { SiteForm } from "@/components/site-form";
import { removeSite, saveSite } from "@/server/actions";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { siteOf } from "@/server/queries";

export const metadata: Metadata = { title: "Edit site" };

export default async function EditSite({ params }: PageProps<"/sites/[id]/edit">) {
  const user = await requireUser();
  const m = await siteOf(await getDb(), user.id, (await params).id);
  if (!m) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/sites/${m.id}`} className="mb-4 inline-flex items-center gap-2 text-soft hover:text-ink"><Icon name="back" size={18} />{m.name}</Link>
      <h1 className="mb-6 text-4xl sm:text-5xl">Edit site</h1>
      <div className="card sm:p-8"><SiteForm action={saveSite.bind(null, m.id)} practice={!!m.practice} submit="Save changes" start={{ name: m.name, url: m.url, method: m.method, expect: m.expect, keyword: m.keyword ?? "", intervalS: String(m.intervalS), timeoutMs: String(m.timeoutMs), slowMs: String(m.slowMs), hue: String(m.hue), isPublic: m.isPublic ? "on" : "" }} /></div>
      <div className="mt-6 px-2"><Sure action={removeSite.bind(null, m.id)} ask="Its whole history goes too." yes="Delete for good">Delete this site</Sure></div>
    </div>
  );
}
