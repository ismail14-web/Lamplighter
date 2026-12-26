import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";

/**
 * Lamplighter requests addresses that strangers type in, so it must never be
 * tricked into reaching the server's own network (known as SSRF).
 */
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");

// Only 2000::/3 is public IPv6 space; these are the exceptions inside it.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) blockedV6.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, "ipv4");
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
    if (mapped) return isPublicAddress(mapped[1]);
    return publicV6.check(ip, "ipv6") && !blockedV6.check(ip, "ipv6");
  }
  return false;
}

export class BlockedAddress extends Error {
  code = "BLOCKED";
}

/**
 * Used as the socket's own DNS lookup, so the address that was approved is
 * exactly the one connected to. Checking beforehand would leave a gap in
 * which the DNS answer could change.
 */
export const guardedLookup: LookupFunction = (host, options, done) => {
  dnsLookup(host, { ...options, all: true }, (err, found) => {
    const list = found as unknown as LookupAddress[];
    if (err) return done(err, "", 0);
    if (!list.length || !list.every((a) => isPublicAddress(a.address))) return done(new BlockedAddress(`${host} is not a public address`), "", 0);
    if (options.all) return (done as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    done(null, list[0].address, list[0].family);
  });
};

export const privateAllowed = () => process.env.ALLOW_PRIVATE_TARGETS === "1";

/** Validates an address typed by a person. Returns the cleaned-up URL or a reason. */
export function parseTarget(input: string): { url: string } | { problem: string } {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { problem: "That doesn't look like a web address." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { problem: "Only http and https addresses can be checked." };
  if (url.username || url.password) return { problem: "Leave usernames and passwords out of the address." };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!privateAllowed()) {
    if (isIP(host) ? !isPublicAddress(host) : !host.includes(".") || /\.(local|internal|localhost)$/i.test(host)) return { problem: "That address isn't reachable from the public internet." };
  }
  url.hash = "";
  return { url: url.href };
}
