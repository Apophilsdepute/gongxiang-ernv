// Test helper: a fresh app on a temporary isolated-demo database.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/server/app.ts';
import { type Config, loadConfig } from '../../src/server/config.ts';
import { openStore } from '../../src/store/db.ts';

export const TEST_PASSCODE = 'test-passcode-only-in-tests';

export function makeTestApp(
  env: Record<string, string | undefined> = {},
  { beforeCreate, ...extra }: { now?: () => number; beforeCreate?: (projectRoot: string) => void } = {},
) {
  const projectRoot = mkdtempSync(join(tmpdir(), 'gx-app-'));
  beforeCreate?.(projectRoot);
  const config: Config = loadConfig(
    { DEMO_MODE: '1', OPERATOR_PASSCODE: TEST_PASSCODE, ...env },
    projectRoot,
  );
  const store = openStore(config.dataDir);
  const ctx = createApp({ config, store, ...extra });
  return {
    ...ctx,
    config,
    store,
    cleanup() {
      store.close();
      rmSync(projectRoot, { recursive: true, force: true });
    },
  };
}
