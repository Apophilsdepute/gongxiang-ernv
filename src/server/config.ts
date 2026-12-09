import { join } from 'node:path';

export type Config = {
  demoMode: boolean;
  operatorPasscode: string;
  /** Fixed: the demo never listens beyond this machine (M00 D2). Not configurable. */
  host: '127.0.0.1';
  port: number;
  /** Fixed: <project>/data. Not configurable, so the server can only open the demo database. */
  dataDir: string;
  /** Fixed: <project>/dist/client, the Vite build served in classroom mode. */
  clientDir: string;
  /** RW-B3 (EXT-003): set only by `presentationConfig`; adds labels, changes no rule. */
  presentation?: true;
  /** AUTH-AUDIENCE-MVP: set only by `audienceConfig`; absent in every presenter configuration. */
  audience?: AudienceSettings;
};

export function loadConfig(env: Record<string, string | undefined>, projectRoot: string): Config {
  const port = env.PORT === undefined ? 8787 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  return {
    demoMode: env.DEMO_MODE === '1',
    operatorPasscode: env.OPERATOR_PASSCODE ?? '',
    host: '127.0.0.1',
    port,
    dataDir: join(projectRoot, 'data'),
    clientDir: join(projectRoot, 'dist', 'client'),
  };
}

/**
 * RW-B3 (EXT-003, OD-RW-22): the presentation dataset's configuration. Same rules as `loadConfig`, but a fixed,
 * separate directory `<project>/data-presentation` (never `<project>/data`) and a separate default port (8803).
 */
export function presentationConfig(env: Record<string, string | undefined>, projectRoot: string): Config {
  const base = loadConfig({ ...env, PORT: env.PORT ?? '8803' }, projectRoot);
  return { ...base, dataDir: join(projectRoot, PRESENTATION_DIR), presentation: true };
}
export const PRESENTATION_DIR = 'data-presentation';

/**
 * AUTH-AUDIENCE-MVP: the multiplayer audience instance (temporary fictional visitor accounts). A separate,
 * fixed directory `<project>/data-audience` and port (8810). Operator tools are never available (`demoMode` false;
 * DEMO_MODE=1 is refused). It still binds 127.0.0.1 only: an HTTPS reverse proxy on the same host is the only
 * way in, and `publicOrigin` is the exact origin that proxy serves.
 */
export type AudienceSettings = {
  /** Exact public origin, e.g. https://demo.example.cn (no path, no trailing slash). */
  publicOrigin: string;
  /** Event admission code carried in the QR code; empty = no code required (local testing only). */
  eventCode: string;
  /** Global cap on visitor accounts (not a tested-capacity claim). */
  maxAccounts: number;
};
export const AUDIENCE_DIR = 'data-audience';

export function audienceConfig(env: Record<string, string | undefined>, projectRoot: string): Config & { audience: AudienceSettings } {
  if (env.DEMO_MODE === '1') throw new Error('Refusing to start the audience instance with DEMO_MODE=1: operator tools are never available to the audience.');
  const base = loadConfig({ ...env, DEMO_MODE: '0', PORT: env.PORT ?? '8810' }, projectRoot);
  const raw = env.AUDIENCE_ORIGIN ?? `http://localhost:${base.port}`;
  let origin: URL;
  try {
    origin = new URL(raw);
  } catch {
    throw new Error(`Invalid AUDIENCE_ORIGIN: ${raw}`);
  }
  const local = origin.hostname === 'localhost' || origin.hostname === '127.0.0.1';
  if (origin.origin !== raw || (origin.protocol !== 'https:' && !(local && origin.protocol === 'http:'))) {
    throw new Error(`AUDIENCE_ORIGIN must be an exact https:// origin (no path or trailing slash): ${raw}`);
  }
  const max = env.AUDIENCE_MAX_ACCOUNTS === undefined ? 300 : Number(env.AUDIENCE_MAX_ACCOUNTS);
  if (!Number.isInteger(max) || max < 1 || max > 5000) throw new Error(`Invalid AUDIENCE_MAX_ACCOUNTS: ${env.AUDIENCE_MAX_ACCOUNTS}`);
  const eventCode = env.AUDIENCE_EVENT_CODE ?? '';
  if (eventCode !== '' && !/^[A-Za-z0-9_-]{6,64}$/.test(eventCode)) throw new Error('AUDIENCE_EVENT_CODE must be 6–64 letters, digits, _ or -');
  return {
    ...base,
    demoMode: false,
    operatorPasscode: '',
    dataDir: join(projectRoot, AUDIENCE_DIR),
    audience: { publicOrigin: origin.origin, eventCode, maxAccounts: max },
  };
}
