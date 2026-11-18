// Test-only server for Playwright: the real app on a throwaway database.
// The developer's own data/demo.sqlite is never touched by browser tests.
// Usage: node tests/e2e/server.ts --port 8788 [--root <dir>]
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadConfig } from '../../src/server/config.ts';
import { startServer } from '../../src/server/main.ts';
import { openStore } from '../../src/store/db.ts';
import { E2E_PASSCODE } from './constants.ts';

const { values } = parseArgs({ options: { port: { type: 'string' }, root: { type: 'string' } } });
const repo = fileURLToPath(new URL('../..', import.meta.url));
const root = values.root ?? mkdtempSync(join(tmpdir(), 'gx-e2e-'));

const config = {
  ...loadConfig({ DEMO_MODE: '1', OPERATOR_PASSCODE: E2E_PASSCODE, PORT: values.port ?? '8788' }, root),
  clientDir: join(repo, 'dist', 'client'),
};
const store = openStore(config.dataDir);
const { server, address } = await startServer(config, store);
console.log(`e2e server on http://${address.address}:${address.port} (data: ${config.dataDir})`);

const stop = () => server.close(() => (store.close(), process.exit(0)));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
