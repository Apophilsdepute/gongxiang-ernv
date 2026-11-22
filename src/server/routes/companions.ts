// Read-only companion profile API (M04 T4; M04_PLAN.md §5–§8; PR-004, 006, 008, 018, 033;
// OD-M4-7, 8, 11, 12; approved refinement a). Thin layer over src/domain/companions.ts.
//
// - The viewer comes only from the server-side session (401 no_persona).
// - Browsing needs requester capability AND at least one recipient the viewer may currently
//   act for (OD-M4-7), decided BEFORE any profile lookup (403 requester_not_eligible).
// - Only listed profiles whose owner is currently companion-eligible are public; everything
//   else (paused, ineligible, malformed, nonexistent) takes the same path to the same 404.
// - The owner may always read their own profile (here in the public shape; the read-only owner
//   view with listing status is GET /api/me/companion-profile).
// - Projections name a companion ONLY by the vetted public alias, never by persona id/name.
// - Strictly read-only (OD-M4-8): no POST/PUT/PATCH/DELETE route exists; such requests fall
//   through to the app's 404 and write nothing.
import { type Context, Hono } from 'hono';
import {
  COMPANION_FILTER_KEYS,
  type CompanionProfile,
  type CompanionProfileRow,
  canBrowseCompanions,
  isProfileOwner,
  isProfilePublic,
  matchesCompanionFilter,
  PROFILE_ID_RE,
  parseCompanionFilter,
  parseProfileRow,
  profileView,
} from '../../domain/companions.ts';
import type { Actor } from '../../domain/recipients.ts';
import type { Store } from '../../store/db.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { filterError, queryPairs } from './discover.ts';
import { readObjectBody, sendError } from './orders.ts';
import { createFromProfile } from '../../store/proposals.ts';
import { respondProposal } from './proposals.ts';

/** A stored row parsed and validated against its owner's persona name; invalid rows fail closed. */
export function loadProfile(store: Store, row: CompanionProfileRow | undefined): CompanionProfile | undefined {
  if (!row) return undefined;
  const owner = store.getPersona(row.persona_id);
  if (!owner || owner.kind !== 'account') return undefined;
  const parsed = parseProfileRow(row, owner.display_name);
  return parsed.ok ? parsed.profile : undefined;
}

/** OD-M4-7 for the acting viewer, recomputed from the database on every request. */
export function viewerCanBrowseCompanions(store: Store, actor: Actor): boolean {
  return canBrowseCompanions(actor, store.listRecipients(), store.listManagerAuths());
}

export function companionRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();

  const actorOf = (c: Context<AppEnv>) => actingAccount(c.get('session'), store);

  routes.get('/', (c) => {
    const actor = actorOf(c);
    if (!actor) return sendError(c, { error: 'no_persona' });
    if (!viewerCanBrowseCompanions(store, actor)) return sendError(c, { error: 'requester_not_eligible' });
    const parsed = parseCompanionFilter(queryPairs(c));
    if (!parsed.ok) return sendError(c, filterError(parsed.field, COMPANION_FILTER_KEYS));
    const items = store.listCompanionProfiles().flatMap((row) => {
      const p = loadProfile(store, row);
      if (!p) return [];
      const owner = store.getAccountState(p.persona_id);
      return isProfilePublic(p, owner) && matchesCompanionFilter(p, parsed.filter) ? [profileView(p, owner)] : [];
    });
    return c.json({ items, total: items.length });
  });

  routes.get('/:profileId', (c) => {
    const actor = actorOf(c);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const extra = queryPairs(c);
    const id = c.req.param('profileId');
    // The owner's own profile is recognised from the viewer's OWN record, never from the
    // requested record, so this check reveals nothing about other profiles.
    const own = loadProfile(store, store.getCompanionProfileByPersona(actor.id));
    const isOwn = own !== undefined && own.id === id && isProfileOwner(actor, own);
    if (!isOwn && !viewerCanBrowseCompanions(store, actor)) return sendError(c, { error: 'requester_not_eligible' });
    if (extra.length > 0) return sendError(c, filterError(extra[0]![0], []));
    if (isOwn) return c.json(profileView(own, store.getAccountState(actor.id)));

    const notFound = () => sendError(c, { error: 'not_found' });
    if (!PROFILE_ID_RE.test(id)) return notFound();
    const p = loadProfile(store, store.getCompanionProfile(id));
    if (!p) return notFound();
    const owner = store.getAccountState(p.persona_id);
    if (!isProfilePublic(p, owner)) return notFound();
    return c.json(profileView(p, owner));
  });

  // M05 Batch 2 (T3): Path B — an eligible requester sends a direct request from a public profile
  // (C05). All checks run inside the store's single transaction (BC-1); refusals write nothing.
  routes.post('/:profileId/proposals', async (c) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    const at = new Date(now());
    return respondProposal(c, store, createFromProfile(store, { actorId, profileId: c.req.param('profileId'), input: body, now: at }), at, 201);
  });

  return routes;
}
