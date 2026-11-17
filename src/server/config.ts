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
