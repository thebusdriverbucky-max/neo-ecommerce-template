import { createHmac } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { logger } from "@/lib/logger";

export const ANONYMOUS_CLIENT = "anonymous";
/** Starts the identifier of a visitor whose address may be made up. */
export const UNVERIFIED_CLIENT = "unverified:";

function networks(...ranges: string[]): BlockList {
  const list = new BlockList();
  for (const range of ranges) {
    const [address, prefix] = range.split("/");
    list.addSubnet(address, Number(prefix), address.includes(":") ? "ipv6" : "ipv4");
  }
  return list;
}

// Proxies, containers and carrier networks: any number of visitors can share
// one of these addresses, so it does not identify anybody.
const PRIVATE_NETWORKS = networks(
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8",
  "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16",
  "::/128", "::1/128", "fc00::/7", "fe80::/10",
);

// https://www.cloudflare.com/ips/ (checked December 2026)
const CLOUDFLARE_NETWORKS = networks(
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
  "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
  "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
  "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32",
  "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32",
);

function contains(list: BlockList, address: string): boolean {
  return list.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

/** A header can list several addresses; null stands for an entry that is none. */
function addressesIn(headers: Headers, name: string): Array<string | null> {
  return (headers.get(name)?.split(",") ?? []).map((entry) => {
    const address = entry.trim().replace(/^::ffff:(?=\d+\.)/i, "");
    return isIP(address) && !address.includes("%") ? address : null;
  });
}

/**
 * The address that connected to this deployment's own proxy. A visitor can
 * send any header, so only the one that proxy writes itself is read.
 * Undefined on a host that is not known.
 */
function connectingAddress(headers: Headers): string | null | undefined {
  // Proxies append to a header; earlier entries come from the visitor.
  const last = (name: string) => addressesIn(headers, name).at(-1) ?? null;
  const configured = process.env.CLIENT_IP_HEADER?.trim();
  if (configured) return /^[\w-]+$/.test(configured) ? last(configured) : null;
  if (process.env.VERCEL === "1") return addressesIn(headers, "x-vercel-forwarded-for")[0] ?? null;
  // Netlify announces itself only while building: see next.config.js.
  if (process.env.BUILD_PLATFORM === "netlify") return last("x-nf-client-connection-ip");
  if (process.env.COOLIFY_RESOURCE_UUID) return last("x-forwarded-for");
  return undefined;
}

function verifiedAddress(headers: Headers, address: string | null): string | null {
  if (!address || contains(PRIVATE_NETWORKS, address)) return null;
  // Behind Cloudflare's proxy many visitors share its addresses. The header is
  // only believed because the connection really came from Cloudflare.
  return contains(CLOUDFLARE_NETWORKS, address) ? addressesIn(headers, "cf-connecting-ip").at(-1) ?? null : address;
}

/**
 * On any other host the address stands in one of these headers, but nobody can
 * say whether a proxy or the visitor wrote it. It tells honest visitors apart.
 */
function reportedAddress(headers: Headers): string | null {
  // DigitalOcean writes its own server into X-Forwarded-For.
  return ["do-connecting-ip", "cf-connecting-ip", "x-forwarded-for", "x-real-ip"]
    .flatMap((name) => addressesIn(headers, name))
    .find((address) => address && !contains(PRIVATE_NETWORKS, address) && !contains(CLOUDFLARE_NETWORKS, address)) ?? null;
}

/** One home or office gets a whole /64 network of IPv6 addresses. */
function ipv6Network(address: string): string {
  const [start, end] = address.split("::").map((part) => (part ? part.split(":") : []));
  const groups = end ? [...start, ...Array(8 - start.length - end.length).fill("0"), ...end] : start;
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":")}::/64`;
}

let warned = false;

/**
 * Identifies a visitor for rate limits by IP address. Vercel, Netlify, Coolify
 * and a Cloudflare proxy in front of them are recognised, and there the address
 * is certain. On other hosts it is marked with UNVERIFIED_CLIENT, unless
 * CLIENT_IP_HEADER is set (see docs/rate-limiting.md). Without any address the visitor is
 * ANONYMOUS_CLIENT.
 */
export function getTrustedClientIdentifier(request: Request): string {
  const connecting = connectingAddress(request.headers);
  const known = connecting !== undefined;
  const address = known ? verifiedAddress(request.headers, connecting) : reportedAddress(request.headers);
  if (address) return `${known ? "" : UNVERIFIED_CLIENT}${isIP(address) === 6 ? ipv6Network(address) : address}`;

  if (!warned && process.env.NODE_ENV === "production") {
    warned = true;
    logger.warn("Visitor IP address unknown: all visitors share one rate limit. Set CLIENT_IP_HEADER, see docs/rate-limiting.md");
  }
  return ANONYMOUS_CLIENT;
}

/** Whether the visitor's address is certain enough to refuse an order because of it. */
export function isVerifiedClient(identifier: string): boolean {
  return identifier !== ANONYMOUS_CLIENT && !identifier.startsWith(UNVERIFIED_CLIENT);
}

/**
 * Keyed HMAC-SHA256 of a trusted client identifier. The raw IP address is
 * never stored; the hash only lets checkout count unpaid reservations per
 * client without Redis. Returns null for an unknown client or when no secret
 * is configured.
 */
export function hashClientIdentifier(identifier: string): string | null {
  if (!identifier || !isVerifiedClient(identifier)) return null;
  const secret = process.env.GUEST_ORDER_TOKEN_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`checkout-client:${identifier}`).digest("hex");
}
