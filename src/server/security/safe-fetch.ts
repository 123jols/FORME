import { lookup as systemLookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { HttpError } from "./errors";

/**
 * Exact host names, or ".example.com" for every subdomain of it. "any-public" is for pages people paste: every public name
 * on the internet. The address checks are the same for both. Whoever uses it must count requests per person and per target.
 */
export type Hosts = readonly string[] | "any-public";
export interface SafeFetchOptions {
  /** Checked again at each redirect. */
  hosts: Hosts;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  accept?: string;
  signal?: AbortSignal;
}
export interface SafeResponse { status: number; url: string; contentType: string; bytes: Buffer }

export type Resolve = (host: string) => Promise<{ address: string; family: number }[]>;
export interface HopResponse { status: number; location?: string; contentType: string; bytes: Buffer }
export interface HopOptions { maxBytes: number; accept: string; signal: AbortSignal }
/** One request without following redirects. Tests swap it. */
export type Hop = (url: URL, options: HopOptions) => Promise<HopResponse>;

/** Thrown when a link points somewhere the server must not go. */
export class BlockedUrlError extends HttpError {
  constructor(message = "That link is not supported.") {
    super(400, "blocked_url", message);
    this.name = "BlockedUrlError";
  }
}

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

/** Public internet addresses only. Mapped, NAT64, link-local and unique-local IPv6 all fall outside 2000::/3. */
export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !blocked.check(address, "ipv4");
  if (isIP(address) === 6) return globalV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  return false;
}

/** Names that only mean something inside a network. Whatever they resolve to is checked again when connecting. */
const INTERNAL = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|arpa|onion|test|example|invalid)$/;
const isPublicName = (host: string) => /^(?=.{4,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(host) && !INTERNAL.test(host);

/** Parses a link and applies every rule that needs no network. */
export function checkUrl(input: string | URL, hosts: Hosts, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(input, base);
  } catch {
    throw new BlockedUrlError("That is not a link.");
  }
  if (url.protocol !== "https:") throw new BlockedUrlError("Only https links work.");
  if (url.username || url.password || url.port) throw new BlockedUrlError();
  const host = url.hostname;
  const allowed = hosts === "any-public" ? isPublicName(host) : hosts.some((entry) => (entry.startsWith(".") ? host.endsWith(entry) : host === entry));
  if (!allowed || isIP(host.replace(/^\[|\]$/g, ""))) throw new BlockedUrlError();
  return url;
}

/** One GET without following a redirect. The caller must pass `location` back in here, never fetch it in another way. */
export async function safeHop(input: string | URL, options: Omit<SafeFetchOptions, "maxRedirects">, hop: Hop = httpsHop()): Promise<HopResponse & { url: URL }> {
  const { hosts, maxBytes = 1024 * 1024, timeoutMs = 8000, accept = "*/*" } = options, url = checkUrl(input, hosts);
  const timeout = AbortSignal.timeout(timeoutMs), signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    return { ...(await hop(url, { maxBytes, accept, signal })), url };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (timeout.aborted) throw new HttpError(504, "timeout", "The other site took too long to answer.");
    throw new HttpError(502, "unreachable", "The other site could not be reached.");
  }
}

/**
 * GET for links that come from people. https only, allowed hosts, public addresses only, each redirect checked like
 * a new link, with limits on time and size. No cookies, no credentials.
 */
export async function safeFetch(input: string | URL, options: SafeFetchOptions, hop: Hop = httpsHop()): Promise<SafeResponse> {
  const { hosts, maxBytes = 1024 * 1024, timeoutMs = 8000, maxRedirects = 4, accept = "*/*" } = options;
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let url = checkUrl(input, hosts);
  for (let redirects = 0; ; redirects++) {
    let response: HopResponse;
    try {
      response = await hop(url, { maxBytes, accept, signal });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (timeout.aborted) throw new HttpError(504, "timeout", "The other site took too long to answer.");
      throw new HttpError(502, "unreachable", "The other site could not be reached.");
    }
    const { status, location, contentType, bytes } = response;
    if (status < 300 || status > 399 || !location) return { status, contentType, bytes, url: url.href };
    if (redirects >= maxRedirects) throw new BlockedUrlError("That link redirects too many times.");
    url = checkUrl(location, hosts, url);
  }
}

const resolveAll: Resolve = (host) => systemLookup(host, { all: true, verbatim: true });

/**
 * Refuses the host if any of its addresses is private, and hands the socket exactly the addresses that were checked,
 * so a second DNS answer cannot differ from the first.
 */
export function guardedLookup(resolve: Resolve = resolveAll): LookupFunction {
  return (host, options, callback) => {
    resolve(host).then(
      (found) => {
        const [first] = found;
        if (!first || found.some(({ address }) => !isPublicAddress(address))) callback(new BlockedUrlError(), "", 0);
        else if (options.all) callback(null, found);
        else callback(null, first.address, first.family);
      },
      (error: NodeJS.ErrnoException) => callback(error, "", 0),
    );
  };
}

export function httpsHop(resolve?: Resolve): Hop {
  return (url, { maxBytes, accept, signal }) =>
    new Promise((done, fail) => {
      const headers = { accept, "accept-encoding": "identity", "user-agent": "Mozilla/5.0 (compatible; link-preview)" };
      const request = httpsRequest(url, { signal, agent: false, lookup: guardedLookup(resolve), headers }, (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        const contentType = response.headers["content-type"] ?? "";
        const stop = (error: Error) => {
          response.destroy();
          fail(error);
        };
        response.on("error", fail);
        if (status >= 300 && status < 400 && location) {
          response.destroy();
          return done({ status, location, contentType, bytes: Buffer.alloc(0) });
        }
        if (!/^(identity)?$/i.test(response.headers["content-encoding"] ?? "")) return stop(new Error("Unexpected encoding."));
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) stop(new HttpError(502, "too_large", "The other site sent too much data."));
          else chunks.push(chunk);
        });
        response.on("end", () => done({ status, contentType, bytes: Buffer.concat(chunks) }));
      });
      request.on("error", fail);
      // Without a listener Node drops the connection silently, and neither an answer nor the timeout would ever arrive.
      request.on("upgrade", (_response, socket) => { socket.destroy(); fail(new Error("Unexpected upgrade.")); });
      request.end();
    });
}
