// M08 Batch 1 T3 (AUTH-M08-B1; N45 / P-18 / AT-22): no outbound network and no external message delivery.
// Static: no M08 module imports or calls any network, process or messaging API. Runtime: a full social
// messaging scenario records no blocked connection or DNS attempt (the accepted test guard records each).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeBookingApp, type T } from '../support/bookings-http.ts';
import { act, as, blockP, get, liftP, markRead, request, SEED, send } from '../support/m08.ts';
import { blockedAttempts } from '../support/no-network.ts';

const M08_FILES = ['src/domain/messaging.ts', 'src/domain/messaging-text.ts', 'src/store/messaging.ts', 'src/server/routes/messages.ts'];
const FORBIDDEN = [
  /\bfetch\s*\(/,
  /from ['"]node:(http|https|http2|net|tls|dgram|dns|child_process|worker_threads)['"]/,
  /from ['"](http|https|net|tls|dgram|dns|child_process|axios|node-fetch|undici|nodemailer|ws)['"]/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\bnew\s+URL\s*\(\s*['"]https?:/,
  /\bsendSms\b|\bsendMail\b|\bnotifyExternal\b|\bwechat\b/i,
];

describe('N45 static: the M08 modules contain no network, process or messaging call', () => {
  for (const f of M08_FILES) {
    it(f, () => {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      for (const re of FORBIDDEN) expect(re.test(src), `${f} ${re}`).toBe(false);
    });
  }
});

describe('N45 runtime: a full social messaging scenario makes no external connection', () => {
  let t: T | undefined;
  afterEach(() => t?.cleanup());
  it('request, accept, send, read, block and lift: no blocked attempt is recorded', async () => {
    const before = blockedAttempts.length;
    t = makeBookingApp();
    const chen = await as(t, 'p-chen');
    const lin = await as(t, 'p-community');
    expect((await act(chen, SEED.request, 'accept', 1)).status).toBe(200);
    expect((await send(chen, SEED.request)).status).toBe(201);
    expect((await send(lin, SEED.request)).status).toBe(201);
    expect((await markRead(chen, SEED.request, 3)).status).toBe(200);
    expect((await request(lin, 'p-zhou')).status).toBe(201);
    expect((await blockP(chen, 'p-community')).status).toBe(200);
    expect((await liftP(chen, 'p-community')).status).toBe(200);
    expect((await get(chen, '/summary')).status).toBe(200);
    expect(blockedAttempts.length).toBe(before);
  });
});
