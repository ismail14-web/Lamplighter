import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import type { TLSSocket } from "node:tls";
import { BlockedAddress, guardedLookup, isPublicAddress, privateAllowed } from "./address";

export type Result = { ok: boolean; ms: number; status: number | null; error: string | null; certExpiresAt: Date | null };
export type Target = { url: string; method: "GET" | "HEAD"; expect: string; keyword: string | null; timeoutMs: number };

const MAX_BODY = 512 * 1024;
const AGENT = "Lamplighter/1.0 (uptime monitor)";

type Reply = { status: number; location: string | null; body: string; cert: Date | null };
type Ask = { method: string; readBody: boolean; signal: AbortSignal; headers?: Record<string, string>; payload?: string };

/** One request over a connection that can only reach public addresses. */
export function request(url: URL, ask: Ask): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const open = privateAllowed();
    // Literal addresses skip DNS, and so would skip the guarded lookup.
    if (!open && isIP(host) && !isPublicAddress(host)) return reject(new BlockedAddress(`${host} is not a public address`));
    const req = (url.protocol === "https:" ? https : http).request(
      url,
      {
        method: ask.method,
        signal: ask.signal,
        agent: false,
        lookup: open ? undefined : guardedLookup,
        headers: { "user-agent": AGENT, accept: "*/*", ...(ask.payload ? { "content-length": Buffer.byteLength(ask.payload) } : {}), ...ask.headers },
      },
      (res) => {
        const validTo = (res.socket as TLSSocket).getPeerCertificate?.()?.valid_to;
        const reply = (body: string): Reply => ({ status: res.statusCode ?? 0, location: res.headers.location ?? null, body, cert: validTo ? new Date(validTo) : null });
        if (!ask.readBody) {
          resolve(reply(""));
          res.destroy();
          return;
        }
        const parts: Buffer[] = [];
        let size = 0;
        const finish = () => resolve(reply(Buffer.concat(parts).toString("utf8")));
        res.on("data", (part: Buffer) => {
          parts.push(part);
          size += part.length;
          if (size >= MAX_BODY) {
            finish();
            res.destroy();
          }
        });
        res.on("end", finish);
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(ask.payload);
  });
}

const PLAIN: Record<string, string> = {
  ENOTFOUND: "The address doesn't exist (DNS)",
  EAI_AGAIN: "The address couldn't be looked up (DNS)",
  ECONNREFUSED: "The server refused the connection",
  ECONNRESET: "The server dropped the connection",
  EHOSTUNREACH: "The server can't be reached",
  ENETUNREACH: "The server can't be reached",
  BLOCKED: "The address isn't on the public internet",
  CERT_HAS_EXPIRED: "The security certificate has expired",
  DEPTH_ZERO_SELF_SIGNED_CERT: "The security certificate isn't trusted",
  SELF_SIGNED_CERT_IN_CHAIN: "The security certificate isn't trusted",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "The security certificate isn't trusted",
  ERR_TLS_CERT_ALTNAME_INVALID: "The security certificate is for another address",
};

export function explain(e: unknown, timeoutMs: number): string {
  const err = e as { code?: string; name?: string };
  if (err.name === "AbortError" || err.name === "TimeoutError" || err.code === "ETIMEDOUT" || err.code === "ABORT_ERR") return `No answer within ${timeoutMs / 1000} s`;
  return PLAIN[err.code ?? ""] ?? "The connection failed";
}

export const statusMatches = (expect: string, status: number) => (expect === "2xx" ? status >= 200 && status < 300 : String(status) === expect);

/** Checks a site once. Never throws: every failure becomes a result. */
export async function probe(t: Target): Promise<Result> {
  const started = performance.now();
  const signal = AbortSignal.timeout(t.timeoutMs);
  const took = () => Math.max(1, Math.round(performance.now() - started));
  const fail = (error: string, status: number | null = null, cert: Date | null = null): Result => ({ ok: false, ms: took(), status, error, certExpiresAt: cert });
  try {
    let url = new URL(t.url);
    const wantsRedirect = /^3\d\d$/.test(t.expect);
    for (let hop = 0; hop <= 5; hop++) {
      const r = await request(url, { method: t.keyword ? "GET" : t.method, readBody: !!t.keyword, signal });
      if (r.location && r.status >= 300 && r.status < 400 && !wantsRedirect) {
        const next = new URL(r.location, url);
        if (next.protocol !== "http:" && next.protocol !== "https:") return fail("It redirects somewhere that isn't a website", r.status);
        url = next;
        continue;
      }
      if (!statusMatches(t.expect, r.status)) return fail(`Answered ${r.status} instead of ${t.expect === "2xx" ? "success" : t.expect}`, r.status, r.cert);
      if (t.keyword && !r.body.includes(t.keyword)) return fail(`The page no longer contains “${t.keyword}”`, r.status, r.cert);
      return { ok: true, ms: took(), status: r.status, error: null, certExpiresAt: r.cert };
    }
    return fail("It redirects too many times");
  } catch (e) {
    return fail(explain(e, t.timeoutMs));
  }
}
