"use client";

import { useActionState } from "react";
import { span } from "@/lib/numbers";
import { addNote, type Reply } from "@/server/actions";
import { Said, Submit } from "./form";
import { StateChip } from "./state";
import { At, Since } from "./when";

export type IncidentView = { id: string; site: string; cause: string; from: number; to: number | null; notes: { id: string; at: number; body: string }[] };

/** On a site's own page its name goes without saying, so the cause leads. */
export function IncidentCard({ i, own = false }: { i: IncidentView; own?: boolean }) {
  const [reply, act] = useActionState<Reply, FormData>(addNote.bind(null, i.id), {});
  return (
    <article className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-2xl">{own ? i.cause : i.site}</h3>
          {!own && <p className="mt-1 text-soft">{i.cause}</p>}
        </div>
        <div className="text-right">
          {i.to === null ? <StateChip look="down" /> : <span className="text-sm text-soft">Solved</span>}
          <p className="figure mt-1.5 text-3xl">{i.to === null ? <Since t={i.from} /> : span(i.to - i.from)}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-soft">Started <At t={i.from} />{i.to !== null && <>, ended <At t={i.to} /></>}</p>
      {i.notes.length > 0 && (
        <ul className="mt-4 space-y-3 border-l-2 border-line pl-4">
          {i.notes.map((n) => <li key={n.id}><p className="whitespace-pre-line">{n.body}</p><p className="mt-0.5 text-sm text-soft"><At t={n.at} /></p></li>)}
        </ul>
      )}
      <details className="mt-4">
        <summary className="w-fit text-[15px] font-medium text-plum underline-offset-4 hover:underline">Write an update</summary>
        <form action={act} className="mt-3 space-y-3">
          <textarea name="body" aria-label="Update" rows={3} maxLength={1000} required defaultValue={reply.values?.body} placeholder="What happened, and what are you doing about it?" className="field" />
          <p className="text-sm text-soft">Shown on your public status page if this site is public.</p>
          <Said reply={reply} />
          <Submit busy="Posting…">Post update</Submit>
        </form>
      </details>
    </article>
  );
}
