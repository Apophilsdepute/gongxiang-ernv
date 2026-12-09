// M09 Batch 3 (M09_PLAN.md §H; OD-M9-13; OD-M9-B3-T0 G3): a community profile — display name, follower and
// following counts, visible posts, follow / unfollow, and 发起私信请求, which only hands the handle to the
// UNCHANGED M08 request composer (消息 → 成员) as a single-use, identity-bound preselection. Nothing is sent
// from here; every M08 rule (requests, R2-S, blocks, restriction, rate limits) applies unchanged. A blocked
// profile is a neutral 404 from the server; the entry is hidden for guests and on one's own profile.
import { useState } from 'preact/hooks';
import { errCode, m9ErrorKey, type MemberPage, type PostCard, setRequestTarget } from '../community.ts';
import { useI18n } from '../i18n.ts';
import { mutate } from '../messaging.ts';
import { navigate } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { Loading, modeOf, PostCardView, usePaged } from './Community.tsx';
import { portraitStyle, withPortrait } from '../photos.ts';

export function Member({ session, handle }: ScreenProps & { handle: string }) {
  const { t } = useI18n();
  const mode = modeOf(session);
  const { live, items, more } = usePaged<PostCard>(handle ? `/api/community/members/${handle}` : null, mode, 'posts');
  const [note, setNote] = useState<string | null>(null);
  if (!handle) return <Loading status={404} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const m = (live.data as unknown as MemberPage).member;
  async function follow() {
    const r = await mutate(`/api/community/members/${handle}/${m.followed_by_me ? 'unfollow' : 'follow'}`, {});
    if (r.kind === 'done' && r.status !== 200) setNote(t(m9ErrorKey(r.status, errCode(r.data))));
    live.reload();
  }
  function request() {
    setRequestTarget(handle);
    navigate('messages');
  }
  return (
    <>
      <div class="card member-head" data-testid="member-profile" data-handle={m.handle}>
        <span class={withPortrait('m9-avatar large', m.display_name)} style={portraitStyle(m.display_name)} aria-hidden="true">
          {[...m.display_name][0] ?? ''}
        </span>
        <h2 data-testid="member-name">{m.display_name}</h2>
        <p class="muted">
          <span data-testid="member-followers">{t('m9.followers', { n: m.follower_count })}</span> · <span data-testid="member-following">{t('m9.following', { n: m.following_count })}</span>
        </p>
        {mode === 'member' && !m.self && (
          <div class="m9-inline">
            <button type="button" class="btn compact" data-testid="member-follow" aria-pressed={!!m.followed_by_me} onClick={() => void follow()}>
              {t(m.followed_by_me ? 'm9.unfollow' : 'm9.follow')}
            </button>
            <button type="button" class="btn secondary compact" data-testid="member-request" onClick={request}>
              {t('m9.requestDm')}
            </button>
          </div>
        )}
        {m.self && (
          <a class="btn secondary small" href="#/me-posts" data-testid="member-own-posts">
            {t('m9.myPosts')}
          </a>
        )}
      </div>
      {note && (
        <p class="notice" role="status" data-testid="member-note">
          {note}
        </p>
      )}
      {items.length === 0 ? (
        <p class="muted" data-testid="member-posts-empty">
          {t('m9.feed.empty')}
        </p>
      ) : (
        <div data-testid="member-posts">
          {items.map((p) => (
            <PostCardView key={p.id} p={p} />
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
