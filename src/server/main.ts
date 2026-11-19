// Entry point: `npm start`. Fictional classroom demo, bound to this machine only.
import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { openStore, type Store } from '../store/db.ts';
import { createApp } from './app.ts';
import { type Config, loadConfig } from './config.ts';

/**
 * Starts the app. `deps.now` exists only so the throwaway browser-test server can use a fixed
 * test clock (tests/e2e/server.ts); the real entry point below never passes it, so the demo
 * always uses the real clock (and therefore the real Asia/Shanghai date).
 */
export function startServer(
  config: Config,
  store: Store,
  deps: { now?: () => number } = {},
): Promise<{ server: Server; address: AddressInfo }> {
  const { app } = createApp({ config, store, ...deps });
  return new Promise((resolve) => {
    const server = serve(
      { fetch: app.fetch, hostname: config.host, port: config.port },
      (address) => resolve({ server, address }),
    ) as Server;
  });
}

if (import.meta.main) {
  const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
  const config = loadConfig(process.env, projectRoot);
  let store: Store;
  try {
    store = openStore(config.dataDir);
  } catch (e) {
    // Nothing was reset, overwritten or deleted (M02 plan §8). Show why and stop.
    console.error('无法打开演示数据库，未做任何更改。/ Could not open the demo database; nothing was changed.');
    console.error((e as Error).message);
    process.exit(1);
  }
  const { server, address } = await startServer(config, store);

  console.log(`演示环境 · 虚构数据 — http://${address.address}:${address.port}`);
  if (!config.demoMode) console.log('DEMO_MODE is not 1: operator functions are disabled.');

  const shutdown = () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
