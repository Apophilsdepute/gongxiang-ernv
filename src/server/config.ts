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
