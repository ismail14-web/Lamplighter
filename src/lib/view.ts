import type { IncidentView } from "@/components/incident";
import type { Point } from "@/components/trend";
import type { Bucket, Report } from "@/server/queries";

/** Only what the browser needs, with dates as plain numbers. */
export const incidentView = (r: Report): IncidentView => ({ id: r.id, site: r.site, cause: r.cause, from: r.startedAt.getTime(), to: r.resolvedAt?.getTime() ?? null, notes: r.notes.map((n) => ({ id: n.id, at: n.at.getTime(), body: n.body })) });
export const point = (b: Bucket): Point => ({ t: b.t, v: b.ms, checks: b.checks, fails: b.fails });
