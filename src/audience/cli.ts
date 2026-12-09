// AUTH-AUDIENCE-MVP: `npm run audience:build | audience:serve | audience:admission -- open|closed|status`.
//
// Every command uses ONLY <project>/data-audience (audienceConfig): never <project>/data, never data-presentation,
// never a path from the command line. `build` runs the UNCHANGED presentation-dataset builder and then the audience
// seed, in-process (no socket), with a one-time operator passcode that is never stored. `serve` starts the audience
// instance on 127.0.0.1 (no operator or moderator routes). `admission` is the owner's switch; it is never reachable
// over HTTP.
import { randomBytes } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPresentationDataset, type DatasetSummary, type Send } from '../presentation/dataset.ts';
import { createApp } from '../server/app.ts';
import { AUDIENCE_DIR, audienceConfig, type Config } from '../server/config.ts';
import { startServer } from '../server/main.ts';
import { enrichDemo } from '../demo/enrich.ts';
import { admissionOpen, countVisitors, setAdmission } from '../store/audience.ts';
import { openStore } from '../store/db.ts';
import { type AudienceSeedSummary, seedAudienceActivity } from './seed.ts';

export const AUDIENCE_MARKER_FILE = 'AUDIENCE_DATASET.json';
export const AUDIENCE_MARKER_KIND = 'gongxiang-ernv audience dataset (fictional; temporary visitor accounts)';
const ALLOWED = new Set([AUDIENCE_MARKER_FILE, 'demo.sqlite', 'demo.sqlite-wal', 'demo.sqlite-shm', 'demo.sqlite-journal']);

export class AudienceDirError extends Error {}
const refuse = (mode: string, why: string): never => {
  throw new AudienceDirError(`Refusing to ${mode}: ${why}; nothing was changed.`);
};

/** The same directory rules as the presentation dataset, for `data-audience`. */
export function checkAudienceDir(dir: string, mode: 'build' | 'serve'): void {
  const abs = resolve(dir);
  if (basename(abs) !== AUDIENCE_DIR) refuse(mode, `${abs} is not a ${AUDIENCE_DIR} directory`);
  let st;
  try {
    st = lstatSync(abs);
  } catch {
    if (mode === 'serve') refuse(mode, `${abs} does not exist: run npm run audience:build first`);
    return;
  }
  if (st.isSymbolicLink() || !st.isDirectory()) refuse(mode, `${abs} is a link or not a directory`);
  if (realpathSync.native(abs) !== join(realpathSync.native(dirname(abs)), AUDIENCE_DIR)) refuse(mode, `${abs} resolves outside its project`);
  const entries = readdirSync(abs);
  if (entries.length === 0) {
    if (mode === 'serve') refuse(mode, `${abs} holds no audience dataset`);
    return;
  }
  for (const e of entries) {
    if (!ALLOWED.has(e)) refuse(mode, `${abs} holds ${JSON.stringify(e)}, which an audience dataset never contains`);
    const es = lstatSync(join(abs, e));
    if (es.isSymbolicLink() || !es.isFile()) refuse(mode, `${join(abs, e)} is not a regular file`);
  }
  if (!entries.includes(AUDIENCE_MARKER_FILE)) refuse(mode, `${abs} is not empty and has no ${AUDIENCE_MARKER_FILE}`);
  let m: { kind?: unknown; status?: unknown } = {};
  try {
    m = JSON.parse(readFileSync(join(abs, AUDIENCE_MARKER_FILE), 'utf8')) as typeof m;
  } catch {
    refuse(mode, 'the marker is not valid JSON');
  }
  if (m.kind !== AUDIENCE_MARKER_KIND) refuse(mode, 'the marker was not written by the audience builder');
  if (m.status !== 'building' && m.status !== 'complete') refuse(mode, 'the marker has an unrecognized status');
  if (mode === 'serve' && m.status !== 'complete') refuse(mode, 'the audience build did not complete: run npm run audience:build again');
}

const marker = (summary: { presentation: DatasetSummary; audience: AudienceSeedSummary } | null, at: string) =>
  summary ? { kind: AUDIENCE_MARKER_KIND, status: 'complete', built_at: at, summary } : { kind: AUDIENCE_MARKER_KIND, status: 'building', started_at: at };

/** Builds (or rebuilds) the audience world. Admission is left CLOSED: the owner opens it explicitly. */
export async function buildAudience(config: Config, wall?: () => number) {
  if (!config.audience) throw new Error('Refusing to build: not an audience configuration.');
  checkAudienceDir(config.dataDir, 'build');
  mkdirSync(config.dataDir, { recursive: true });
  checkAudienceDir(config.dataDir, 'build');
  writeFileSync(join(config.dataDir, AUDIENCE_MARKER_FILE), `${JSON.stringify(marker(null, new Date().toISOString()), null, 2)}\n`);
  const passcode = randomBytes(24).toString('base64url');
  // The OFFLINE build config: operator routes exist only here, in-process, for the builder's own requests.
  const { audience: _omit, ...plain } = config;
  const buildConfig: Config = { ...plain, demoMode: true, operatorPasscode: passcode };
  const store = openStore(buildConfig.dataDir);
  try {
    const { app } = createApp({ config: buildConfig, store, ...(wall ? { now: wall } : {}) });
    const send: Send = (url, init) => app.request(url, init);
    const origin = `http://localhost:${buildConfig.port}`;
    const presentation = await buildPresentationDataset(send, { origin, passcode });
    // AUTH-DEMO-POLISH: the same fictional population and activity as the enriched presenter dataset.
    const enrichment = await enrichDemo(store, buildConfig, { passcode, ...(wall ? { wall } : {}) });
    const audience = await seedAudienceActivity(send, { origin, passcode });
    setAdmission(store, 'closed');
    const summary = { presentation, enrichment, audience };
    writeFileSync(join(config.dataDir, AUDIENCE_MARKER_FILE), `${JSON.stringify(marker(summary, new Date().toISOString()), null, 2)}\n`);
    return summary;
  } finally {
    store.close();
  }
}

if (import.meta.main) {
  const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
  const fail = (e: unknown) => {
    console.error((e as Error).message);
    process.exit(1);
  };
  let config: ReturnType<typeof audienceConfig>;
  try {
    config = audienceConfig(process.env, projectRoot);
  } catch (e) {
    fail(e);
  }
  const cmd = process.argv[2];
  if (cmd === 'build') {
    try {
      const s = await buildAudience(config!);
      console.log(`观众体验数据已生成 / Audience dataset built: ${config!.dataDir}`);
      console.log(JSON.stringify({ enrichment: s.enrichment, audience: s.audience }, null, 2));
      console.log('报名入口仍关闭 / Admission is CLOSED. Open it with: npm run audience:admission -- open');
    } catch (e) {
      fail(e);
    }
  } else if (cmd === 'serve') {
    try {
      checkAudienceDir(config!.dataDir, 'serve');
    } catch (e) {
      fail(e);
    }
    const store = openStore(config!.dataDir);
    const { server, address } = await startServer(config!, store);
    console.log(`观众体验 · 虚构数据 / Audience instance · fictional data — http://${address.address}:${address.port}`);
    console.log(`Public origin: ${config!.audience.publicOrigin} · admission ${admissionOpen(store) ? 'OPEN' : 'CLOSED'} · visitors ${countVisitors(store)}/${config!.audience.maxAccounts}`);
    if (config!.audience.eventCode === '') console.log('WARNING: AUDIENCE_EVENT_CODE is empty: anyone with the URL can join while admission is open.');
    const shutdown = () => server.close(() => (store.close(), process.exit(0)));
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } else if (cmd === 'admission') {
    const arg = process.argv[3];
    try {
      checkAudienceDir(config!.dataDir, 'serve');
    } catch (e) {
      fail(e);
    }
    const store = openStore(config!.dataDir);
    try {
      if (arg === 'open' || arg === 'closed') setAdmission(store, arg);
      else if (arg !== 'status') throw new Error('Usage: npm run audience:admission -- open|closed|status');
      console.log(`admission ${admissionOpen(store) ? 'OPEN' : 'CLOSED'} · visitors ${countVisitors(store)}/${config!.audience.maxAccounts}`);
    } catch (e) {
      fail(e);
    } finally {
      store.close();
    }
  } else {
    console.error('Usage: node src/audience/cli.ts build|serve|admission open|closed|status');
    process.exit(2);
  }
}
