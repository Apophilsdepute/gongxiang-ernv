// Entry point: `npm start`. Fictional classroom demo, bound to this machine only.
import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { openStore, type Store } from '../store/db.ts';
import { createApp } from './app.ts';
import { type Config, loadConfig } from './config.ts';

export function startServer(
  config: Config,
  store: Store,
): Promise<{ server: Server; address: AddressInfo }> {
  const { app } = createApp({ config, store });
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
  const store = openStore(config.dataDir);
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
