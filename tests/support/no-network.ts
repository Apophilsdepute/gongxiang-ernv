// Loaded before every Vitest file (vitest.config.ts setupFiles).
// Blocks any TCP connection or DNS lookup to a non-loopback host inside test
// processes. It does NOT affect npm, CI setup or Playwright: those are separate processes.
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost', '::ffff:127.0.0.1']);
export const blockedAttempts: string[] = [];

function check(host: string | undefined): void {
  const h = host ?? 'localhost';
  if (!LOOPBACK.has(h)) {
    blockedAttempts.push(h);
    throw new Error(`External network blocked in tests: ${h}`);
  }
}

// Single choke point for TCP: net, http, https, tls and fetch (undici) all call Socket#connect.
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
  let first = args[0];
  if (Array.isArray(first)) first = first[0]; // internal normalized form
  if (first && typeof first === 'object') {
    const o = first as { host?: string; path?: string };
    if (o.path === undefined) check(o.host); // a `path` is a local IPC pipe/socket
  } else if (typeof first === 'number' || /^\d+$/.test(String(first))) {
    check(typeof args[1] === 'string' ? args[1] : undefined);
  }
  return (realConnect as (...a: unknown[]) => net.Socket).apply(this, args);
} as typeof net.Socket.prototype.connect;

const realLookup = dns.lookup;
dns.lookup = function (hostname: string, ...rest: unknown[]) {
  check(hostname);
  return (realLookup as (...a: unknown[]) => void)(hostname, ...rest);
} as typeof dns.lookup;

const realPromiseLookup = dns.promises.lookup;
dns.promises.lookup = (async (hostname: string, ...rest: unknown[]) => {
  check(hostname);
  return (realPromiseLookup as (...a: unknown[]) => unknown)(hostname, ...rest);
}) as typeof dns.promises.lookup;

syncBuiltinESMExports();
