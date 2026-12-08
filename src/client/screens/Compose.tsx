// M09 Batch 3 (M09_PLAN.md §H, F03): compose and edit a post. The media picker lists ONLY the assets the
// server reports as attachable by the caller right now (GET /api/community/media-options, labelled 已获模拟授权);
// the client never decides authorization — the server re-checks eligibility inside the write transaction and
// answers media_not_authorized otherwise. On edit, the post's current assets are shown so the author can keep
// or remove them (removing every withdrawn asset clears the withdrawal; a re-grant never does).
import { useEffect, useRef, useState } from 'preact/hooks';
import { errCode, m9ErrorKey, type MediaOption, newClientId, type OwnPost, titleOf, useM9Live } from '../community.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { identityGeneration, onIdentityChange } from '../identity.ts';
import { mutate } from '../messaging.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { Loading, modeOf } from './Community.tsx';

// VI-2A: the one-time publication notice. A successful response is not proof of public visibility, so the
// notice is derived from the returned post's authoritative own_status, and only the two known states get one
// (anything else keeps the post screen's own status line). It is held in memory only, for exactly one post,
// one operation and one identity generation; any identity change (persona switch, logout, session
// invalidation, reset) drops it, and it is consumed by the first post screen that matches it.
type PublishNotice = { postId: string; op: 'create' | 'edit'; status: string; identity: number };
let pendingNotice: PublishNotice | null = null;
onIdentityChange(() => {
  pendingNotice = null;
});
const NOTICE_KEY: Record<'create' | 'edit', Partial<Record<string, MessageKey>>> = {
  create: { visible: 'vi2a.notice.published', held_review: 'vi2a.notice.submitted' },
  edit: { visible: 'vi2a.notice.saved', held_review: 'vi2a.notice.savedReview' },
};
/** Returns (and consumes) the notice for this post under the current identity, or null. */
export function takePublishNotice(postId: string): MessageKey | null {
  const n = pendingNotice;
  if (!n || n.postId !== postId) return null;
  pendingNotice = null;
  if (n.identity !== identityGeneration()) return null;
  return NOTICE_KEY[n.op][n.status] ?? null;
}

const MAX_MEDIA = 4;
const MAX_BODY = 1000;

function Editor({ initial, postId, version }: { initial: { body: string; media: { asset_id: string; title: MediaOption['title']; current: boolean }[] }; postId: string | null; version: number | null }) {
  const { t, locale } = useI18n();
  const options = useM9Live<{ viewer: string; items: MediaOption[] }>('/api/community/media-options', 'member', 15000);
  const [body, setBody] = useState(initial.body);
  const [picked, setPicked] = useState<string[]>(initial.media.map((m) => m.asset_id));
  const [clientId] = useState(newClientId);
  // The edit is based on the version the editor opened with; a newer version (another tab) is a conflict, not
  // a silent overwrite, and does not discard the draft (review L3).
  const [baseVersion] = useState(version);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // VI-2A: a synchronous in-flight guard (a second click before the next render sends nothing), and the
  // screen it was started on: a completion after unmounting or navigating away neither navigates nor
  // leaves a notice. A completion under another identity is already discarded by mutate ('stale').
  const inflight = useRef(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  if (options.status !== 200 || !options.data) return <Loading status={options.status} />;
  const authorized = new Set(options.data.items.map((o) => o.asset_id));
  const choices = [...initial.media.filter((m) => !authorized.has(m.asset_id)).map((m) => ({ asset_id: m.asset_id, title: m.title, ok: false })), ...options.data.items.map((o) => ({ asset_id: o.asset_id, title: o.title, ok: true }))];
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_MEDIA ? [...p, id] : p));
  async function submit() {
    if (pending || inflight.current) return;
    const length = [...body.trim()].length;
    if (length === 0 || length > MAX_BODY) return setNote(t('m9.compose.length'));
    inflight.current = true;
    const startedAt = location.hash;
    const identity = identityGeneration();
    setPending(true);
    setNote(null);
    const r = postId
      ? await mutate<{ post: OwnPost }>(`/api/community/posts/${postId}/edit`, { expected_version: baseVersion, body, media: picked })
      : await mutate<{ post: OwnPost }>('/api/community/posts', { client_id: clientId, body, media: picked });
    inflight.current = false;
    if (!alive.current || location.hash !== startedAt || identity !== identityGeneration()) return;
    setPending(false);
    if (r.kind === 'unavailable') return setNote(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if ((r.status === 200 || r.status === 201) && r.data?.post) {
      pendingNotice = { postId: r.data.post.id, op: postId ? 'edit' : 'create', status: r.data.post.own_status, identity };
      location.hash = hrefFor('post', r.data.post.id);
      return;
    }
    const code = errCode(r.data);
    const cat = (r.data as { rule_category?: string } | null)?.rule_category;
    setNote(code === 'content_prohibited' ? t('m9.err.prohibitedCat', { cat: t(cat === 'offplatform_payment' ? 'm9.reason.offplatform_payment' : 'm9.reason.prohibited_service') }) : t(m9ErrorKey(r.status, code)));
  }
  return (
    <div class="card" data-testid="composer">
      <p class="sim-badge">{t('m9.label')}</p>
      <label class="field">
        <span>{t('m9.compose.body')}</span>
        <textarea data-testid="compose-text" maxLength={MAX_BODY} value={body} onInput={(e) => setBody(e.currentTarget.value)} />
      </label>
      <h2 class="section-title">{t('m9.compose.media')}</h2>
      <p class="muted">{t('m9.compose.mediaHint', { n: MAX_MEDIA })}</p>
      {choices.length === 0 ? (
        <p class="muted" data-testid="media-none">
          {t('m9.compose.noMedia')}
        </p>
      ) : (
        <div data-testid="media-picker">
          {choices.map((c) => (
            <label class="row m9-pick" key={c.asset_id} data-testid="media-choice" data-asset={c.asset_id} data-authorized={String(c.ok)}>
              <span>
                <input type="checkbox" checked={picked.includes(c.asset_id)} onChange={() => toggle(c.asset_id)} /> {titleOf(c.title, locale)}
              </span>
              <small class={c.ok ? 'badge ok' : 'badge warn'}>{t(c.ok ? 'm9.compose.authorized' : 'm9.compose.notAuthorized')}</small>
            </label>
          ))}
        </div>
      )}
      <button type="button" class={pending ? 'btn is-pending' : 'btn'} data-testid="compose-submit" disabled={pending} aria-busy={pending} onClick={() => void submit()}>
        {pending && <span class="spinner" aria-hidden="true" />}
        <span>{t(postId ? 'm9.compose.save' : 'm9.compose.publish')}</span>
      </button>
      {pending && (
        <p class="visually-hidden" role="status" data-testid="compose-pending">
          {t(postId ? 'vi2a.saving' : 'vi2a.publishing')}
        </p>
      )}
      {note && (
        <p class="notice" role="status" data-testid="compose-note">
          {note}
        </p>
      )}
    </div>
  );
}

export function Compose({ session }: ScreenProps) {
  if (modeOf(session) === 'guest') return <Loading status={401} />;
  return <Editor initial={{ body: '', media: [] }} postId={null} version={null} />;
}

export function EditPost({ session, postId }: ScreenProps & { postId: string }) {
  const { t } = useI18n();
  const member = modeOf(session) === 'member';
  const live = useM9Live<{ viewer: string; post: OwnPost & { mine: boolean } }>(member && postId ? `/api/community/posts/${postId}` : null, 'member', 60000);
  if (!member) return <Loading status={401} />;
  if (!postId) return <Loading status={404} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const p = live.data.post;
  if (!p.mine || p.own_status === 'removed') return <p class="muted" data-testid="edit-unavailable">{t('m9.err.transition')}</p>;
  return <Editor key={p.id} initial={{ body: p.body, media: p.media.map((m) => ({ asset_id: m.asset_id, title: m.title, current: true })) }} postId={p.id} version={p.version} />;
}
