// M09 Batch 2 test support (AUTH-M09-B2): a worker thread with its OWN connection to a scratch database. It
// waits on a shared barrier so all workers start together, runs one M09 store operation and reports the
// result. Runs under Node's built-in TypeScript type stripping. Scratch databases only.
import { parentPort, workerData } from 'node:worker_threads';
import { openStore } from '../../src/store/db.ts';
import { createPost, decide, deletePost, editPost, setLike } from '../../src/store/community.ts';
import { grant, revoke } from '../../src/store/media-auth.ts';

type Job = { dataDir: string; barrier: SharedArrayBuffer; op: string; actorId: string | null; args: Record<string, unknown>; nowMs: number };
const job = workerData as Job;
const store = openStore(job.dataDir);
const flag = new Int32Array(job.barrier);
Atomics.add(flag, 1, 1);
Atomics.wait(flag, 0, 0);
const now = new Date(job.nowMs);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const a = job.args as any;
let result: unknown;
try {
  const w = { store, caller: job.actorId as string, now };
  switch (job.op) {
    case 'create':
      result = createPost(w, { clientId: a.clientId, body: a.body, media: a.media }, true);
      break;
    case 'edit':
      result = editPost(w, a.id, { expectedVersion: a.version, body: a.body, media: a.media }, true);
      break;
    case 'delete':
      result = deletePost(w, a.id, a.version);
      break;
    case 'like':
      result = setLike(w, a.id, true, true);
      break;
    case 'decide':
      result = decide(w, 'post', a.id, { expectedVersion: a.version, action: a.action, reason: a.reason ?? null, finding: a.finding ?? null, ack: a.ack ?? [] });
      break;
    case 'grant':
      result = grant({ store, caller: job.actorId, now }, a.v, true);
      break;
    case 'revoke':
      result = revoke({ store, caller: job.actorId, now }, a.id, a.version);
      break;
  }
} catch (e) {
  result = { ok: false, error: 'thrown', message: (e as Error).message };
} finally {
  store.close();
}
parentPort!.postMessage(JSON.parse(JSON.stringify(result ?? null)));
