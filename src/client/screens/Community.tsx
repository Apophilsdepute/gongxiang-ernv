// M09 Batch 3 (M09_PLAN.md §H): 社区 — the feed (全部 / 关注), post cards and 我的动态 (own posts with status).
// Guests read `all` only; members also `following`. Every read is identity-bound (community.ts). The server
// decides visibility: held, removed, withdrawn, deleted and blocked content never reaches this screen except
// the author's own posts on 我的动态. All user text renders as plain text. Media are same-origin catalogue
// images whose authorization the server re-checks on every request.
import { useEffect, useRef, useState } from 'preact/hooks';
import { type MediaItem, mediaSrc, type OwnPost, type Page, type PostCard, readOnce9, titleOf, useM9Live } from '../community.ts';
import { translate, useI18n } from '../i18n.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { levelName } from '../rewards.ts';
import { Icon } from '../components/Icon.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import { PHOTO_ASSET_IDS, portraitStyle, withPortrait } from '../photos.ts';

export const modeOf = (session: ScreenProps['session']) => (session.actingPersonaId ? ('member' as const) : ('guest' as const));

export function Loading({ status }: { status: number | 'neutral' | null }) {
  const { t } = useI18n();
  if (status === null) return <p class="muted">{t('common.loading')}</p>;
  if (status === 401) return <p class="muted" data-testid="m9-sign-in">{t('m9.signIn')}</p>;
  if (status === 403 || status === 404) return <p class="muted" data-testid="m9-unavailable">{t('m9.err.unavailable')}</p>;
  return <p class="error">{t(status === 'neutral' ? 'error.msg.neutral' : status === 0 ? 'error.offline' : 'common.loadError')}</p>;
}

/** One catalogue image (or the simulated-video poster) for a given authorization context. */
export function MediaView({ m, ctx }: { m: MediaItem; ctx: { post: string } | { compose: true } | { mod: string } }) {
  const { t, locale } = useI18n();
  const src = mediaSrc(m.asset_id, ctx);
  return (
    <figure class="m9-media" data-testid="m9-media" data-asset={m.asset_id}>
      {src && <img src={src} alt={titleOf(m.title, locale)} width={320} height={200} loading="lazy" />}
      {/* VI-4: an approved photograph says AI-generated; the SVG illustrations keep their label. */}
      <figcaption>
        {[...new Set([titleOf(m.title, locale), t(m.kind === 'video' ? 'm9.media.video' : 'm9.media.synthetic'), PHOTO_ASSET_IDS.includes(m.asset_id) ? t('vi4.photo.label') : ''])]
          .filter(Boolean)
          .join(' · ')}
      </figcaption>
    </figure>
  );
}

/** The localized level badge for a social author (D-RW-B1-2). Renders nothing for a hidden or unknown level. */
/* RW-B2 */
export function LevelBadge({ level }: { level: unknown }) {
  const { locale } = useI18n();
  const name = levelName(locale, level);
  if (name === null) return null;
  return (
    <span class="badge ok rw-level-badge" data-testid="level-badge" data-level={String(level)}>
      {name}
    </span>
  );
}

/**
 * VI-2A: an editorial card in a single chronological column (no ranking is implied). Authorized media come
 * first, uncropped at their own aspect ratio; a text-only post gets no placeholder image. Same data, links,
 * test ids and texts as before.
 */
export function PostCardView({ p }: { p: PostCard }) {
  const { t } = useI18n();
  return (
    <article class={p.media.length > 0 ? 'card m9-post has-media' : 'card m9-post text-only'} data-testid="post-card" data-post={p.id}>
      <header class="m9-post-head">
        <a href={hrefFor('member', p.author.handle)} data-testid="post-author" class="m9-author">
          <span class={withPortrait('m9-avatar', p.author.display_name)} style={portraitStyle(p.author.display_name)} aria-hidden="true">
            {[...p.author.display_name][0] ?? ''}
          </span>
          <strong>{p.author.display_name}</strong>
        </a>
        <LevelBadge level={p.author.level_badge} />
        <small class="muted m9-time">
          {beijingTime(p.published_at)}
          {p.edited ? ` · ${t('m9.edited')}` : ''}
        </small>
      </header>
      {p.media.length > 0 && (
        <div class={p.media.length > 1 ? 'm9-media-row multi' : 'm9-media-row'}>
          {p.media.map((m) => (
            <MediaView key={m.asset_id} m={m} ctx={{ post: p.id }} />
          ))}
        </div>
      )}
      <a class="m9-post-body" href={hrefFor('post', p.id)} data-testid="post-open">
        <p class="m9-text">{p.excerpt}</p>
      </a>
      <footer class="m9-post-foot muted">
        <span class="m9-stat">
          <Icon name="heart" size={20} filled={p.liked_by_me} class={p.liked_by_me ? 'liked' : undefined} />
          <span data-testid="post-likes">{t('m9.likes', { n: p.like_count })}</span>
        </span>
        <span class="m9-stat">
          <Icon name="comment" size={20} />
          <span data-testid="post-comments">{t('m9.comments', { n: p.comment_count })}</span>
        </span>
        {p.liked_by_me && <span class="badge ok">{t('m9.liked')}</span>}
      </footer>
    </article>
  );
}

/** A polled first page plus explicitly loaded older pages (dropped whenever the first page changes). */
export function usePaged<T extends { id: string }>(path: string | null, mode: 'guest' | 'member', key: 'items' | 'posts' = 'items') {
  const live = useM9Live<Record<string, unknown>>(path, mode);
  const [older, setOlder] = useState<{ items: T[]; cursor: string | null }>({ items: [], cursor: null });
  const first = live.status === 200 && live.data ? ((live.data[key] as T[]) ?? []) : [];
  const firstCursor = live.status === 200 && live.data ? ((live.data.next_cursor as string | null) ?? null) : null;
  const sig = first.map((x) => x.id).join(',');
  // Older pages belong to one path and one first page: a change of either drops them, and an answer to a
  // request started before that change (or a duplicate request for the same cursor) is ignored.
  const epoch = useRef(0);
  const inflight = useRef(false);
  useEffect(() => {
    epoch.current++;
    inflight.current = false;
    setOlder({ items: [], cursor: null });
  }, [sig, path]);
  const cursor = older.cursor ?? (older.items.length === 0 ? firstCursor : null);
  async function more() {
    if (!cursor || path === null || inflight.current) return;
    const started = epoch.current;
    inflight.current = true;
    const sep = path.includes('?') ? '&' : '?';
    const r = await readOnce9<Record<string, unknown>>(`${path}${sep}cursor=${encodeURIComponent(cursor)}`, mode);
    if (started !== epoch.current) return;
    inflight.current = false;
    if (r?.status === 200 && r.data)
      setOlder((o) => {
        const have = new Set(o.items.map((x) => x.id));
        return { items: [...o.items, ...((r.data![key] as T[]) ?? []).filter((x) => !have.has(x.id))], cursor: (r.data!.next_cursor as string | null) ?? null };
      });
  }
  const seen = new Set(first.map((x) => x.id));
  return { live, items: [...first, ...older.items.filter((x) => !seen.has(x.id))], more: cursor ? more : null };
}

export function Community({ session }: ScreenProps) {
  const { t, locale } = useI18n();
  const mode = modeOf(session);
  const [filter, setFilter] = useState<'all' | 'following'>('all');
  const { live, items, more } = usePaged<PostCard>(`/api/community/feed?filter=${mode === 'guest' ? 'all' : filter}`, mode);
  return (
    <>
      {/* VI-2A: the community hero carries the official slogan 两代一带 (in both languages), its approved English
          rendering in English, and the unchanged simulation label. */}
      <section class="community-hero" data-testid="community-hero">
        <div class="hero-text">
          <p class="hero-slogan" lang="zh-CN">
            {translate('zh-CN', 'vi2a.hero.slogan')}
          </p>
          {locale === 'en' && (
            <p class="hero-slogan-sub" data-testid="hero-slogan-en">
              {t('vi2a.hero.slogan')}
            </p>
          )}
          <p class="hero-welcome">{t('vi2a.hero.welcome')}</p>
          <p class="sim-badge" data-testid="community-label">
            {t('m9.label')}
          </p>
        </div>
        {/* VI-3B (VI_3_T0.md §5): the decorative mascot beside the slogan, Idle (static under reduced motion). */}
        <Mascot animation="idle" size={96} class="hero-mascot" />
      </section>
      <div class="feed-tabs">
        <button type="button" aria-pressed={filter === 'all'} class={filter === 'all' ? 'feed-tab active' : 'feed-tab'} data-testid="feed-all" onClick={() => setFilter('all')}>
          {t('m9.feed.all')}
        </button>
        {mode === 'member' && (
          <button type="button" aria-pressed={filter === 'following'} class={filter === 'following' ? 'feed-tab active' : 'feed-tab'} data-testid="feed-following" onClick={() => setFilter('following')}>
            {t('m9.feed.following')}
          </button>
        )}
        {mode === 'member' && (
          <span class="feed-tab-actions">
            <a class="btn secondary compact" href="#/me-posts" data-testid="me-posts-link">
              {t('m9.myPosts')}
            </a>
            <a class="btn compact" href="#/compose" data-testid="compose-link">
              <Icon name="pen" size={20} />
              <span>{t('m9.compose')}</span>
            </a>
          </span>
        )}
      </div>
      {mode === 'guest' && (
        <p class="muted" data-testid="guest-hint">
          {t('m9.guestHint')}
        </p>
      )}
      {live.status !== 200 ? (
        <Loading status={live.status} />
      ) : items.length === 0 ? (
        <div class="card empty" data-testid="feed-empty">
          <p>{t(filter === 'following' ? 'm9.feed.emptyFollowing' : 'm9.feed.empty')}</p>
        </div>
      ) : (
        <div data-testid="feed-list">
          {items.map((p) => (
            <PostCardView key={p.id} p={p} />
          ))}
        </div>
      )}
      {more && (
        <button type="button" class="btn secondary" data-testid="feed-more" onClick={() => void more()}>
          {t('m9.more')}
        </button>
      )}
    </>
  );
}

const STATUS_KEY = { visible: 'm9.status.visible', held_review: 'm9.status.held', removed: 'm9.status.removed' } as const;

/** 我的动态: the author's own non-deleted posts with their status, withdrawal overlay and removal reason category. */
export function MyPosts({ session }: ScreenProps) {
  const { t } = useI18n();
  const mode = modeOf(session);
  const { live, items, more } = usePaged<OwnPost>(mode === 'guest' ? null : '/api/community/me/posts', mode);
  if (mode === 'guest') return <Loading status={401} />;
  if (live.status !== 200) return <Loading status={live.status} />;
  return (
    <>
      {items.length === 0 ? (
        <div class="card empty" data-testid="me-posts-empty">
          <p>{t('m9.myPosts.empty')}</p>
        </div>
      ) : (
        <div class="card" data-testid="me-posts-list">
          {items.map((p) => (
            <a class="list-item" key={p.id} href={hrefFor('post', p.id)} data-testid="own-post" data-post={p.id} data-status={p.own_status} data-withdrawn={String(p.withdrawn)}>
              <span>
                <strong class="m9-text">{p.body.slice(0, 40)}</strong>
                <small>
                  <span class={p.own_status === 'visible' && !p.withdrawn ? 'badge ok' : 'badge warn'}>{t(STATUS_KEY[p.own_status])}</span>
                  {p.withdrawn && <span class="badge warn" data-testid="own-post-withdrawn"> {t('m9.status.withdrawn')}</span>}
                  {p.removal_reason && <span class="muted"> · {t('m9.reasonPrefix')}{t(reasonKey(p.removal_reason))}</span>}
                </small>
              </span>
              <span class="chevron">›</span>
            </a>
          ))}
        </div>
      )}
      {more && (
        <button type="button" class="btn secondary" onClick={() => void more()}>
          {t('m9.more')}
        </button>
      )}
    </>
  );
}

export const REASONS = ['prohibited_service', 'offplatform_payment', 'harassment', 'private_information', 'unauthorized_media', 'other'] as const;
export const reasonKey = (r: string) => (`m9.reason.${(REASONS as readonly string[]).includes(r) ? r : 'other'}` as `m9.reason.${(typeof REASONS)[number]}`);
