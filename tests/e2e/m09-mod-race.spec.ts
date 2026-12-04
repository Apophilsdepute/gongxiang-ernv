// AUTH-M09-POSTMERGE-FIX-1: regression coverage for the community moderation selection race found in
// CI 47209597191 (attempt 1, `m09.spec.ts:199`). A decision completes only against the selection instance
// it was started from: an earlier success message cannot satisfy a later decision's check, a late answer
// never closes or overwrites a newer selection (A → B → A included), and the decided item still leaves the
// queue. Decision answers are held deterministically at the network layer. Throwaway server.
import type { Page } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs } from './m07-support.ts';
import { m9Api, P } from './m09-support.ts';

const queueItem = (page: Page, id: string) => page.locator(`[data-testid="queue-item"][data-id="${id}"]`);

/** Holds the answer to one post decision until released; `arrived` resolves once the request is in flight. */
async function holdDecision(page: Page, postId: string) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let arrived!: () => void;
  const inFlight = new Promise<void>((r) => (arrived = r));
  await page.route(`**/api/mod/community/post/${postId}/decide`, async (route) => {
    arrived();
    await gate;
    await route.continue();
  });
  return { release, inFlight };
}

for (const lang of LANGS) {
  test.describe(`[${lang}] M09 moderation selection race`, () => {
    /** The moderator has completed one decision (keep on a reported post), so a success note is showing. */
    async function afterFirstDecision(page: Page, baseURL: string) {
      const wang = await m9Api(baseURL, 'p-wang');
      expect((await wang.post('/api/community/reports', { client_id: '00000000-0000-4000-8000-00000000b001', target_kind: 'post', target_id: P.chenTea, category: 'other' })).status).toBe(201);
      await wang.dispose();
      await actAs(page, baseURL, 'p-moderator');
      await page.goto(url(lang, 'mod-community'));
      await expect(page.getByTestId('mod-queue')).toBeVisible();
      const ev = page.getByTestId('mod-evidence');
      await queueItem(page, P.chenTea).click();
      await ev.getByTestId('mod-action').selectOption('keep');
      await ev.getByTestId('mod-decide').click();
      await expect(page.getByTestId('mod-note')).toHaveText(T(lang, 'm9.mod.decided'));
      await expect(ev).toHaveCount(0);
      return ev;
    }

    /** Starts an approval (with the false-positive finding) of the held benign post; its answer is held. */
    async function startHeldApproval(page: Page) {
      const ev = page.getByTestId('mod-evidence');
      const held = await holdDecision(page, P.heldBenign);
      await queueItem(page, P.heldBenign).click();
      await ev.getByTestId('mod-action').selectOption('approve');
      await ev.getByTestId('mod-finding').check();
      await ev.getByTestId('mod-decide').click();
      await held.inFlight;
      return held;
    }

    test('an earlier success message cannot satisfy a later decision; the correct completion updates the queue', async ({ page, baseURL }) => {
      const ev = await afterFirstDecision(page, baseURL!);
      const held = await startHeldApproval(page);
      // The decision is in flight: no success message may be showing for it yet.
      await expect(ev.getByTestId('mod-decide')).toBeDisabled();
      await expect(page.getByTestId('mod-note')).toHaveCount(0);
      held.release();
      await expect(page.getByTestId('mod-note')).toHaveText(T(lang, 'm9.mod.decided'));
      await expect(ev).toHaveCount(0);
      await expect(queueItem(page, P.heldBenign)).toHaveCount(0);
    });

    test('a delayed decision cannot close or overwrite another selected item', async ({ page, baseURL }) => {
      const ev = await afterFirstDecision(page, baseURL!);
      const held = await startHeldApproval(page);
      await queueItem(page, P.heldPrivate).click(); // the moderator moves on
      await expect(ev).toHaveAttribute('data-id', P.heldPrivate);
      await ev.getByTestId('mod-action').selectOption('remove');
      await ev.getByTestId('mod-reason').selectOption('private_information');
      held.release(); // the earlier decision completes now
      await expect(queueItem(page, P.heldBenign)).toHaveCount(0); // its completion still refreshed the queue
      await expect(ev).toHaveAttribute('data-id', P.heldPrivate); // the newer selection stayed open…
      await expect(ev.getByTestId('mod-action')).toHaveValue('remove'); // …with the moderator's choices
      await expect(ev.getByTestId('mod-reason')).toHaveValue('private_information');
      await expect(page.getByTestId('mod-note')).toHaveCount(0); // and no feedback that belongs to another item
      await ev.getByTestId('mod-decide').click();
      await expect(page.getByTestId('mod-note')).toHaveText(T(lang, 'm9.mod.decided'));
      await expect(ev).toHaveCount(0);
      await expect(queueItem(page, P.heldPrivate)).toHaveCount(0);
    });

    test('A → B → A: the reopened item is a distinct selection that a late completion of the first cannot close', async ({ page, baseURL }) => {
      const ev = await afterFirstDecision(page, baseURL!);
      const held = await startHeldApproval(page); // A, first instance
      await queueItem(page, P.heldPrivate).click(); // B
      await expect(ev).toHaveAttribute('data-id', P.heldPrivate);
      await queueItem(page, P.heldBenign).click(); // A again: a new instance with fresh state
      await expect(ev).toHaveAttribute('data-id', P.heldBenign);
      await expect(ev.getByTestId('mod-action')).toHaveValue('');
      await ev.getByTestId('mod-action').selectOption('remove');
      held.release(); // the first instance's decision completes
      await expect(queueItem(page, P.heldBenign)).toHaveCount(0); // the queue reflects the completed approval
      await expect(ev).toHaveAttribute('data-id', P.heldBenign); // the second instance stays open
      await expect(ev.getByTestId('mod-action')).toHaveValue('remove');
      await expect(page.getByTestId('mod-note')).toHaveCount(0);
      await expect(ev.getByTestId('evidence-status')).toHaveText(T(lang, 'm9.status.visible'), { timeout: 10_000 }); // its live evidence refreshes (3 s poll)
    });
  });
}
