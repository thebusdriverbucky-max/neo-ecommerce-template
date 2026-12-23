import { createHmac } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { logger } from "@/lib/logger";

export const ANONYMOUS_CLIENT = "anonymous";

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

/** The address in one header, or null when it holds no valid IP address. */
function addressIn(headers: Headers, name: string, entry: "first" | "last"): string | null {
  const value = headers.get(name)?.split(",").at(entry === "first" ? 0 : -1)?.trim() ?? "";
  const address = value.replace(/^::ffff:(?=\d+\.)/i, "");
  return isIP(address) && !address.includes("%") ? address : null;
}

/**
 * The address that connected to this deployment's own proxy. A visitor can
 * send any header, so only the one that proxy writes itself is read.
 */
function connectingAddress(headers: Headers): string | null {
  const configured = process.env.CLIENT_IP_HEADER?.trim();
  if (configured) {
    // Proxies append to X-Forwarded-For; earlier entries come from the visitor.
    return /^[\w-]+$/.test(configured) ? addressIn(headers, configured, "last") : null;
  }
  if (process.env.VERCEL === "1") return addressIn(headers, "x-vercel-forwarded-for", "first");
  // Netlify announces itself only while building: see next.config.js.
  if (process.env.BUILD_PLATFORM === "netlify") return addressIn(headers, "x-nf-client-connection-ip", "last");
  if (process.env.COOLIFY_RESOURCE_UUID) return addressIn(headers, "x-forwarded-for", "last");
  return null;
}

function visitorAddress(headers: Headers): string | null {
  const address = connectingAddress(headers);
  if (!address || contains(PRIVATE_NETWORKS, address)) return null;
  // Behind Cloudflare's proxy many visitors share its addresses. The header is
  // only believed because the connection really came from Cloudflare.
  return contains(CLOUDFLARE_NETWORKS, address) ? addressIn(headers, "cf-connecting-ip", "last") : address;
}

/** One home or office gets a whole /64 network of IPv6 addresses. */
function ipv6Network(address: string): string {
  const [start, end] = address.split("::").map((part) => (part ? part.split(":") : []));
  const groups = end ? [...start, ...Array(8 - start.length - end.length).fill("0"), ...end] : start;
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":")}::/64`;
}

let warned = false;

/**
 * Identifies a visitor for rate limits by the IP address the hosting platform
 * reports, or returns ANONYMOUS_CLIENT when it is not known. Vercel, Netlify,
 * Coolify and a Cloudflare proxy in front of them are recognised; other hosts
 * need CLIENT_IP_HEADER (see README.md).
 */
export function getTrustedClientIdentifier(request: Request): string {
  const address = visitorAddress(request.headers);
  if (address) return isIP(address) === 6 ? ipv6Network(address) : address;

  if (!warned && process.env.NODE_ENV === "production") {
    warned = true;
    logger.warn("Visitor IP address unknown: all visitors share one rate limit. Set CLIENT_IP_HEADER, see README.md");
  }
  return ANONYMOUS_CLIENT;
}

/**
 * Keyed HMAC-SHA256 of a trusted client identifier. The raw IP address is
 * never stored; the hash only lets checkout count unpaid reservations per
 * client without Redis. Returns null for an unknown client or when no secret
 * is configured.
 */
export function hashClientIdentifier(identifier: string): string | null {
  if (!identifier || identifier === ANONYMOUS_CLIENT) return null;
  const secret = process.env.GUEST_ORDER_TOKEN_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`checkout-client:${identifier}`).digest("hex");
}
