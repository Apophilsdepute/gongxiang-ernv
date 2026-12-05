// M10 Batch 3 (AUTH-M10-B3): browser-test helpers. PRECONDITIONS (closed visits, incidents, a removal) use the
// accepted HTTP APIs, as the M07–M09 browser tests do; every behaviour under test is driven through the real UI.
// Throwaway e2e server and database only; every test starts from the reset baseline (fixtures.ts).
import type { Page } from '@playwright/test';
import { expect, operatorApi } from './fixtures.ts';
import { awaitingA, clockTo, confirmedA, confirmedB, personaApi } from './m07-support.ts';
import { m8Api } from './m08-support.ts';

/** An API context whose M10 writes carry the generation token and `expected_viewer` (setup only). */
export const m10Api = m8Api;

/** Path A closed `completed` by 王阿姨's confirmation (companion 小陈); the demo clock then moves to the slot end. */
export async function closedA(baseURL: string): Promise<string> {
  const id = await confirmedA(baseURL);
  await awaitingA(baseURL, id);
  const wang = await personaApi(baseURL, 'p-wang');
  expect((await wang.post(`/api/bookings/${id}/visit/confirm`, { expectedVersion: 4 })).status).toBe(200);
  await wang.dispose();
  await clockTo(baseURL, id, 'E'); // past the slot: the source proposal is no longer live (M05; D-M10-B2-1)
  return id;
}

/** Path B (李女士 for accountless 李奶奶, 小陈, chat at home, Mon 12-21 15:00, 90 min) closed `completed` by 李女士; the demo clock then moves to the slot end. */
export async function closedB(baseURL: string): Promise<string> {
  const id = await confirmedB(baseURL);
  await clockTo(baseURL, id, 'A');
  const chen = await personaApi(baseURL, 'p-chen');
  const li = await personaApi(baseURL, 'p-li-daughter');
  const op = await operatorApi(baseURL);
  expect((await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 })).status).toBe(200);
  expect((await op.post('/api/ops/arrival-consent/open', { data: {} })).status()).toBe(200);
  expect((await op.post('/api/ops/arrival-consent/decision', { data: { bookingId: id, expectedVersion: 1, decision: 'grant' } })).status()).toBe(200);
  expect((await chen.post(`/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 })).status).toBe(200);
  expect((await chen.post(`/api/bookings/${id}/visit/check-out`, { expectedVersion: 3 })).status).toBe(200);
  expect((await li.post(`/api/bookings/${id}/visit/confirm`, { expectedVersion: 4 })).status).toBe(200);
  await op.dispose();
  await chen.dispose();
  await li.dispose();
  await clockTo(baseURL, id, 'E'); // past the slot: the source proposal is no longer live (M05; D-M10-B2-1)
  return id;
}

/** Path A in progress, then 王阿姨 files an urgent safety incident about the visit (the M10 emergency trigger). */
export async function urgentIncidentA(baseURL: string): Promise<{ bookingId: string; incidentId: string }> {
  const id = await confirmedA(baseURL);
  await clockTo(baseURL, id, 'A');
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  expect((await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 })).status).toBe(200);
  expect((await wang.post(`/api/bookings/${id}/visit/arrival-decision`, { expectedVersion: 1, decision: 'grant' })).status).toBe(200);
  expect((await chen.post(`/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 })).status).toBe(200);
  const r = await wang.post(`/api/bookings/${id}/visit/incidents`, { category: 'safety_concern', severity: 'urgent' });
  expect([200, 201]).toContain(r.status);
  await chen.dispose();
  await wang.dispose();
  const mod = await personaApi(baseURL, 'p-moderator');
  const q = await mod.get('/api/mod/queue');
  await mod.dispose();
  const incidentId = JSON.stringify(q.body).match(/in-[0-9a-f]{16}/)?.[0];
  expect(incidentId, 'the incident is in the moderator queue').toBeTruthy();
  return { bookingId: id, incidentId: incidentId! };
}

/** The moderator triages and closes an incident through the accepted M07 V15 routes (setup only). */
export async function closeIncident(baseURL: string, incidentId: string, moderator = 'p-moderator') {
  const mod = await personaApi(baseURL, moderator);
  expect((await mod.post(`/api/mod/incidents/${incidentId}/triage`, {})).status).toBe(200);
  expect((await mod.post(`/api/mod/incidents/${incidentId}/close`, {})).status).toBe(200);
  await mod.dispose();
}

/** A date input set through the UI (the browser's own date control accepts YYYY-MM-DD with fill). */
export const fillDate = (page: Page, testId: string, date: string) => page.getByTestId(testId).fill(date);
