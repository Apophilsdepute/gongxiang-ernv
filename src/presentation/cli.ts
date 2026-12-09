// RW-B3 (EXT-003): `npm run presentation:build` and `npm run presentation:serve`.
//
// Both use ONLY <project>/data-presentation (presentationConfig). They never open <project>/data, the regression or
// browser-test databases, or a path given on the command line. `build` runs the scenario builder in-process through
// the app's own request handler (no listening socket); `serve` is the ordinary server on the presentation database,
// with the presentation labels on. Loopback only, as always.
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.ts';
import { presentationConfig, type Config } from '../server/config.ts';
import { startServer } from '../server/main.ts';
import { openStore, type Store } from '../store/db.ts';
import { enrichDemo } from '../demo/enrich.ts';
import { buildPresentationDataset, checkPresentationDir, markerPath, presentationMarker, type DatasetSummary, type Send } from './dataset.ts';

/**
 * Builds into `config.dataDir` (a presentation directory). Exported for the dataset tests; `wall` and `wrap` (which
 * wraps the request function, to simulate a refused request) are test-only and unused by the command line.
 */
export async function buildInto(
  config: Config,
  wall?: () => number,
  wrap: (send: Send) => Send = (send) => send,
  /** AUTH-DEMO-POLISH: an optional layer run after the dataset, before the marker is marked complete (the CLI's enrichment). */
  extra?: (store: Store, buildConfig: Config, passcode: string) => Promise<unknown>,
): Promise<DatasetSummary> {
  if (config.presentation !== true) throw new Error('Refusing to build: not a presentation configuration.');
  checkPresentationDir(config.dataDir, 'build');
  mkdirSync(config.dataDir, { recursive: true });
  checkPresentationDir(config.dataDir, 'build'); // again, now that it exists: a real directory inside the project
  // Claim the directory before anything is written, so a build that fails part-way can simply be run again;
  // `serve` refuses anything but a complete build.
  writeFileSync(markerPath(config.dataDir), `${JSON.stringify(presentationMarker(null, new Date().toISOString()), null, 2)}\n`);
  // The builder logs in with a one-time operator passcode of its own; nothing is stored.
  const passcode = randomBytes(24).toString('base64url');
  const buildConfig: Config = { ...config, demoMode: true, operatorPasscode: passcode };
  const store = openStore(buildConfig.dataDir);
  try {
    const { app } = createApp({ config: buildConfig, store, ...(wall ? { now: wall } : {}) });
    const summary = await buildPresentationDataset(wrap((url, init) => app.request(url, init)), { origin: `http://localhost:${buildConfig.port}`, passcode });
    const enrichment = extra ? await extra(store, buildConfig, passcode) : undefined;
    const marker = presentationMarker(summary, new Date().toISOString());
    writeFileSync(markerPath(config.dataDir), `${JSON.stringify(enrichment === undefined ? marker : { ...marker, enrichment }, null, 2)}\n`);
    return summary;
  } finally {
    store.close();
  }
}

if (import.meta.main) {
  const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
  const config = presentationConfig(process.env, projectRoot);
  const cmd = process.argv[2];
  if (cmd === 'build' || cmd === 'build-plain') {
    // `build` adds the demonstration enrichment layer (AUTH-DEMO-POLISH); `build-plain` is the accepted RW-B3 dataset alone.
    try {
      let enrichment: unknown;
      const summary = await buildInto(config, undefined, undefined, cmd === 'build' ? async (store, buildConfig, passcode) => (enrichment = await enrichDemo(store, buildConfig, { passcode })) : undefined);
      console.log(`演示数据集已生成 / Presentation dataset built: ${config.dataDir}`);
      console.log(JSON.stringify(summary, null, 2));
      if (enrichment) console.log(JSON.stringify({ enrichment }, null, 2));
    } catch (e) {
      console.error((e as Error).message);
      process.exit(1);
    }
  } else if (cmd === 'serve') {
    try {
      checkPresentationDir(config.dataDir, 'serve'); // the same directory checks, plus a complete build
    } catch (e) {
      console.error('没有完整的演示数据集，请先运行 npm run presentation:build。/ No complete presentation dataset.');
      console.error((e as Error).message);
      process.exit(1);
    }
    const store = openStore(config.dataDir);
    const { server, address } = await startServer(config, store);
    console.log(`演示数据集 · 虚构数据 / Presentation dataset · fictional data — http://${address.address}:${address.port}`);
    if (!config.demoMode) console.log('DEMO_MODE is not 1: operator functions are disabled.');
    const shutdown = () => server.close(() => (store.close(), process.exit(0)));
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } else {
    console.error('Usage: node src/presentation/cli.ts build|build-plain|serve');
    process.exit(2);
  }
}
