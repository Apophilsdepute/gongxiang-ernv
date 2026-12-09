// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.2a, §D I-4; final clarification 4): the authorization-checked
// same-origin media route. Bytes come only from the server-side catalogue manifest (no path parameter, no
// uploads, no external fetch). Every request re-checks LIVE authorization, including moderator evidence
// (`?mod=`): an asset that depicts a fictional recipient is served only while every depicted recipient has an
// active, covering authorization naming the post's author. Every refusal is the same neutral 404.
import { rasterBytes } from '../media-files.ts';
import { Hono } from 'hono';
import { COMMENT_ID_RE, POST_ID_RE } from '../../domain/community.ts';
import { catalogEntry } from '../../domain/media-catalog.ts';
import { mediaOf, modTarget, postRow, readablePost, readQuery } from '../../store/community.ts';
import { assetFacts, ineligibleFor, servableFor } from '../../store/media-auth.ts';
import { isModerator } from '../../store/messaging.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { liveIdentity, queryEntries } from './messages.ts';

const ASSET_RE = /^ma-[0-9a-f]{16}$/;

export function mediaRoutes({ store, sessions }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who } = liveIdentity({ store, sessions });

  routes.get('/:assetId', (c) => {
    const notFound = () => c.json({ error: 'not_found' }, 404);
    const id = c.req.param('assetId');
    if (!ASSET_RE.test(id)) return notFound();
    const entry = catalogEntry(id);
    const facts = assetFacts(store, id);
    if (!entry || !facts) return notFound();
    const query = readQuery(queryEntries(c), ['post', 'compose', 'mod']);
    if (!query || Object.keys(query).length > 1) return notFound();
    const w = who(c);
    const viewer = w?.account.id ?? null;

    let ok = false;
    if (query.post !== undefined) {
      const p = POST_ID_RE.test(query.post) ? postRow(store, query.post) : undefined;
      if (p && mediaOf(store, p.id, p.current_rev).includes(id)) {
        // (a) a post the viewer may read; the author also sees their own non-deleted, non-withdrawn post.
        const own = viewer !== null && p.author_account_id === viewer && p.status !== 'deleted' && p.media_withdrawn_at === null;
        ok = (readablePost(store, viewer, p) || own) && servableFor(store, id, p.author_account_id);
      }
    } else if (query.compose !== undefined) {
      // (b) an account currently eligible to attach the asset.
      ok = query.compose === '1' && viewer !== null && ineligibleFor(store, viewer, [id]).length === 0;
    } else if (query.mod !== undefined) {
      // (c) an active, non-conflicted moderator viewing the target's evidence; the media authorization is live.
      const m = /^(post|comment):(.+)$/.exec(query.mod);
      const kind = m?.[1] as 'post' | 'comment' | undefined;
      const acct = viewer !== null ? store.getAccountState(viewer) : undefined;
      if (m && kind && (kind === 'post' ? POST_ID_RE : COMMENT_ID_RE).test(m[2]!) && acct?.status === 'active' && isModerator(store, viewer!)) {
        const t = modTarget(store, viewer!, kind, m[2]!);
        if (t && t !== 'conflict' && kind === 'post') ok = mediaOf(store, t.post.id, t.post.current_rev).includes(id) && servableFor(store, id, t.post.author_account_id);
      }
    }
    // (d) an asset that depicts nobody is always servable from the catalogue.
    if (!ok && !facts.identifiable && facts.subjects.length === 0) ok = true;
    if (!ok) return notFound();
    // VI-4: a photograph is served from its pinned server-only file; a missing or altered file fails closed.
    const src = entry.variant.source;
    const raster = 'file' in src ? rasterBytes(src) : null;
    if ('file' in src && raster === null) return notFound();

    c.header('Content-Type', entry.variant.mime);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Vary', 'Cookie');
    // D-M9-B2-1: Cache-Control and the CSP come from the unchanged global middleware (`no-store`; default-src
    // 'self' with no inline script), which runs after this handler and would override per-route values.
    return 'inline_svg' in src ? c.body(src.inline_svg) : c.body(new Uint8Array(raster!));
  });

  return routes;
}
