// Test-only worker for M06 Batch 2 HTTP concurrency (FC-B2-1): builds its OWN app instance and
// database connection on the same scratch project root, logs in as the operator and acts as one
// persona, waits on a shared barrier so every racer fires together, sends ONE real HTTP request
// through the full route stack and reports {status, body}. Runs under Node's TypeScript stripping.
import { parentPort, workerData } from 'node:worker_threads';
import { createApp } from '../../src/server/app.ts';
import { loadConfig } from '../../src/server/config.ts';
import { openStore } from '../../src/store/db.ts';
import { client } from './client.ts';

type Job = { projectRoot: string; passcode: string; nowMs: number; personaId: string; path: string; body: unknown; barrier: SharedArrayBuffer };
const job = workerData as Job;
const config = loadConfig({ DEMO_MODE: '1', OPERATOR_PASSCODE: job.passcode }, job.projectRoot);
const store = openStore(config.dataDir);
const { app } = createApp({ config, store, now: () => job.nowMs });
const flag = new Int32Array(job.barrier);
let result: unknown;
try {
  const c = client(app);
  if ((await c.post('/api/ops/login', { passcode: job.passcode })).status !== 200) throw new Error('login failed');
  if ((await c.post('/api/ops/switch', { personaId: job.personaId })).status !== 200) throw new Error('switch failed');
  Atomics.add(flag, 1, 1); // ready
  Atomics.wait(flag, 0, 0); // until released
  const res = await c.post(job.path, job.body);
  result = { status: res.status, body: await res.json() };
} catch (e) {
  result = { status: -1, body: { error: 'thrown', message: (e as Error).message } };
} finally {
  store.close();
}
parentPort!.postMessage(result);
