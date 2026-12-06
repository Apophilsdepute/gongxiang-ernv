// RW-B1 test support (AUTH-RW-B1, new): a worker thread with its OWN connection to a scratch database, released
// from a shared barrier to run one rewards store operation (C7 concurrency). Scratch databases only.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { purchase, syncAccount } from '../../src/store/rewards.ts';

type Job = { dataDir: string; barrier: SharedArrayBuffer; op: 'shop' | 'sync'; account: string; args: Record<string, unknown>; nowMs: number };
const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1);
Atomics.wait(flag, 0, 0);
const now = new Date(job.nowMs);
let result: unknown;
try {
  if (job.op === 'shop') result = purchase(store, { account: job.account, clientId: job.args.clientId as string, item: job.args.item as never, now, revalidate: () => true });
  else result = syncAccount(store, { account: job.account, now, revalidate: () => true });
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(JSON.parse(JSON.stringify(result ?? null)));
