// M09 Batch 3 (M09_PLAN.md §H): a post — body, media, like, comments and one level of replies, reports, and
// for the author edit and delete with status labels. Reads are identity-bound and polled, so a moderator
// removal, a block or a media withdrawal elsewhere replaces the post with the neutral "unavailable" copy on
// the next read. Writes are generation-bound (messaging.ts mutate). The server decides every permission.
import { useEffect, useRef, useState } from 'preact/hooks';
import { CONTENT_REPORT_CATEGORIES } from '../../domain/community.ts';
import { type CommentView, errCode, m9ErrorKey, newClientId, type Page, type PostDetail as Detail, useM9Live } from '../community.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { mutate } from '../messaging.ts';
import { hrefFor, navigate } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Icon } from '../components/Icon.tsx';
import { LevelBadge, Loading, MediaView, modeOf, reasonKey } from './Community.tsx';
import { takePublishNotice } from './Compose.tsx';
import { portraitStyle, withPortrait } from '../photos.ts';

type Target = { kind: 'post' | 'comment'; id: string };

function ReportBox({ target, onDone }: { target: Target; onDone: (note: string) => void }) {
  const { t } = useI18n();
  const [category, setCategory] = useState<string>('');
  const [clientId] = useState(newClientId);
  async function send() {
    if (!category) return;
    const r = await mutate('/api/community/reports', { client_id: clientId, target_kind: target.kind, target_id: target.id, category });
    if (r.kind === 'unavailable') return onDone(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    onDone(r.status === 201 || r.status === 200 ? t('m9.report.sent') : t(m9ErrorKey(r.status, errCode(r.data))));
  }
  return (
    <div class="m9-report" data-testid="report-box">
      <label class="field">
        <span>{t('m9.report.category')}</span>
        <select data-testid="report-category" value={category} onChange={(e) => setCategory(e.currentTarget.value)}>
          <option value="">{t('m9.report.choose')}</option>
          {CONTENT_REPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`m9.cat.${c}` as MessageKey)}
            </option>
          ))}
        </select>
      </label>
      <button type="button" class="btn secondary small" data-testid="report-send" disabled={!category} onClick={() => void send()}>
        {t('m9.report.send')}
      </button>
    </div>
  );
}

function CommentItem({ c, member, onReply, onChanged, setNote }: { c: CommentView; member: boolean; onReply: (id: string) => void; onChanged: () => void; setNote: (s: string) => void }) {
  const { t } = useI18n();
  const [reporting, setReporting] = useState(false);
  if (c.placeholder) {
    return (
      <li class="m9-comment" data-testid="comment-placeholder" data-comment={c.id}>
        <p class="muted">{t('m9.comment.unavailable')}</p>
        {c.replies.length > 0 && <Replies list={c.replies} member={member} onReply={onReply} onChanged={onChanged} setNote={setNote} />}
      </li>
    );
  }
  async function del() {
    if (c.placeholder || c.version === undefined) return;
    const r = await mutate(`/api/community/comments/${c.id}/delete`, { expected_version: c.version });
    if (r.kind === 'done' && r.status !== 200) setNote(t(m9ErrorKey(r.status, errCode(r.data))));
    onChanged();
  }
  return (
    <li class="m9-comment" data-testid="comment-item" data-comment={c.id}>
      <p>
        <a href={hrefFor('member', c.author.handle)}>
          <strong>{c.author.display_name}</strong>
        </a>{' '}
        <LevelBadge level={c.author.level_badge} />{' '}
        <small class="muted">{beijingTime(c.at)}</small>
        {c.own_status && c.own_status !== 'visible' && (
          <span class="badge warn" data-testid="comment-status">
            {' '}
            {t(c.own_status === 'held_review' ? 'm9.status.held' : 'm9.status.removed')}
          </span>
        )}
      </p>
      <p class="m9-text">{c.body}</p>
      {member && (
        <div class="m9-inline">
          <button type="button" class="btn secondary small" data-testid="comment-reply" onClick={() => onReply(c.id)}>
            {t('m9.reply')}
          </button>
          {c.mine ? (
            <button type="button" class="btn secondary small" data-testid="comment-delete" onClick={() => void del()}>
              {t('m9.delete')}
            </button>
          ) : (
            <button type="button" class="btn secondary small" data-testid="comment-report" onClick={() => setReporting((v) => !v)}>
              {t('m9.report')}
            </button>
          )}
        </div>
      )}
      {reporting && (
        <ReportBox
          target={{ kind: 'comment', id: c.id }}
          onDone={(n) => {
            setReporting(false);
            setNote(n);
          }}
        />
      )}
      {c.replies.length > 0 && <Replies list={c.replies} member={member} onReply={onReply} onChanged={onChanged} setNote={setNote} />}
    </li>
  );
}

function Replies({ list, ...rest }: { list: CommentView[]; member: boolean; onReply: (id: string) => void; onChanged: () => void; setNote: (s: string) => void }) {
  return (
    <ul class="m9-replies" data-testid="reply-list">
      {list.map((r) => (
        <CommentItem key={r.id} c={r} {...rest} />
      ))}
    </ul>
  );
}

export function PostDetail({ session, postId }: ScreenProps & { postId: string }) {
  const { t } = useI18n();
  const mode = modeOf(session);
  const member = mode === 'member';
  const live = useM9Live<{ viewer: string | null; post: Detail }>(postId ? `/api/community/posts/${postId}` : null, mode);
  const comments = useM9Live<Page<CommentView>>(postId ? `/api/community/posts/${postId}/comments` : null, mode);
  const [note, setNote] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [clientId, setClientId] = useState(newClientId);
  const [reporting, setReporting] = useState(false);
  const [pending, setPending] = useState(false);
  // VI-2A: the like control. `likeBusy` is a synchronous in-flight guard (no second request before the next
  // render); `liking` is its visual disabled state. The pop plays only after the server confirmed a
  // transition into the liked state; unliking gets the quiet status line only. Nothing is optimistic:
  // aria-pressed and the count always come from the authoritative post read.
  const likeBusy = useRef(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const [liking, setLiking] = useState(false);
  const [pop, setPop] = useState(0);
  const [likeStatus, setLikeStatus] = useState('');
  // VI-2A: the one-time publication notice for this post, operation and identity (consumed once).
  const [published] = useState(() => (postId ? takePublishNotice(postId) : null));
  if (!postId) return <Loading status={404} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const p = live.data.post;
  const reload = () => {
    live.reload();
    comments.reload();
  };
  async function like() {
    if (likeBusy.current) return;
    likeBusy.current = true;
    setLiking(true);
    setLikeStatus('');
    const wasLiked = !!p.liked_by_me;
    const r = await mutate<{ liked?: unknown }>(`/api/community/posts/${p.id}/${wasLiked ? 'unlike' : 'like'}`, {});
    if (!alive.current) return; // navigated away or another identity: nothing is shown
    likeBusy.current = false;
    setLiking(false);
    if (r.kind === 'stale') return;
    if (r.kind === 'done' && r.status === 200) {
      const liked = r.data?.liked === true;
      if (liked && !wasLiked) setPop((n) => n + 1);
      setLikeStatus(t(liked ? 'vi2a.like.done' : 'vi2a.unlike.done'));
    } else if (r.kind === 'done') setNote(t(m9ErrorKey(r.status, errCode(r.data))));
    reload();
  }
  async function comment() {
    if (pending || text.trim().length === 0) return;
    setPending(true);
    setNote(null);
    const r = await mutate('/api/community/posts/' + p.id + '/comments', { client_id: clientId, body: text, ...(replyTo ? { parent_id: replyTo } : {}) });
    setPending(false);
    if (r.kind === 'unavailable') return setNote(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 201 || r.status === 200) {
      setText('');
      setReplyTo(null);
      setClientId(newClientId());
      const status = (r.data as { comment?: { own_status?: string } } | null)?.comment?.own_status;
      setNote(t(status === 'held_review' ? 'm9.comment.held' : 'm9.comment.sent'));
      comments.reload();
    } else setNote(t(m9ErrorKey(r.status, errCode(r.data))));
  }
  async function del() {
    if (!p.mine) return;
    const r = await mutate(`/api/community/posts/${p.id}/delete`, { expected_version: p.version });
    if (r.kind === 'done' && r.status === 200) navigate('me-posts');
    else if (r.kind === 'done') setNote(t(m9ErrorKey(r.status, errCode(r.data))));
  }
  const body = p.body;
  return (
    <>
      {published && (
        <p class="notice publish-notice" role="status" data-testid="publish-notice">
          {t(published)}
        </p>
      )}
      <article class="card m9-post m9-post-detail" data-testid="post-detail" data-post={p.id}>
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
        {p.mine && (p.own_status !== 'visible' || p.withdrawn) && (
          <p class="notice" data-testid="post-own-status" data-status={p.own_status}>
            {t(p.own_status === 'held_review' ? 'm9.status.held' : p.own_status === 'removed' ? 'm9.status.removed' : 'm9.status.visible')}
            {p.withdrawn ? ` · ${t('m9.status.withdrawn')}` : ''}
            {p.removal_reason ? ` · ${t('m9.reasonPrefix')}${t(reasonKey(p.removal_reason))}` : ''}
          </p>
        )}
        <p class="m9-text" data-testid="post-body">
          {body}
        </p>
        {p.media.length > 0 && (
          <div class="m9-media-row">
            {p.media.map((m) =>
              m.shown === false ? (
                <p key={m.asset_id} class="muted" data-testid="media-withdrawn">
                  {t('m9.media.withdrawn')}
                </p>
              ) : (
                <MediaView key={m.asset_id} m={m} ctx={{ post: p.id }} />
              ),
            )}
          </div>
        )}
        <footer class="m9-post-foot">
          <span class="muted m9-stat">
            <span key={pop} class={pop > 0 && p.liked_by_me ? 'like-heart heart-pop' : 'like-heart'}>
              <Icon name="heart" size={20} filled={!!p.liked_by_me} class={p.liked_by_me ? 'liked' : undefined} />
            </span>
            <span data-testid="post-likes">{t('m9.likes', { n: p.like_count })}</span>
          </span>
          {member && (
            <button
              type="button"
              class={p.liked_by_me ? 'btn secondary small like-btn is-liked' : 'btn secondary small like-btn'}
              data-testid="post-like"
              aria-pressed={!!p.liked_by_me}
              aria-busy={liking}
              disabled={liking}
              onClick={() => void like()}
            >
              {t(p.liked_by_me ? 'm9.unlike' : 'm9.like')}
            </button>
          )}
          {member && !p.mine && (
            <button type="button" class="btn secondary small" data-testid="post-report" onClick={() => setReporting((v) => !v)}>
              {t('m9.report')}
            </button>
          )}
          {p.mine && p.own_status !== 'removed' && (
            <a class="btn secondary small" href={hrefFor('post-edit', p.id)} data-testid="post-edit">
              {t('m9.edit')}
            </a>
          )}
          {p.mine && (
            <button type="button" class="btn danger small" data-testid="post-delete" onClick={() => void del()}>
              {t('m9.delete')}
            </button>
          )}
        </footer>
        {reporting && (
          <ReportBox
            target={{ kind: 'post', id: p.id }}
            onDone={(n) => {
              setReporting(false);
              setNote(n);
            }}
          />
        )}
      </article>
      <p class="visually-hidden" role="status" data-testid="like-status">
        {likeStatus}
      </p>
      {note && (
        <p class="notice" role="status" data-testid="post-note">
          {note}
        </p>
      )}
      <h2 class="section-title">{t('m9.comments.title')}</h2>
      {comments.status === 200 && comments.data ? (
        comments.data.items.length === 0 ? (
          <p class="muted" data-testid="comments-empty">
            {t('m9.comments.empty')}
          </p>
        ) : (
          <ul class="card m9-comments" data-testid="comment-list">
            {comments.data.items.map((c) => (
              <CommentItem key={c.id} c={c} member={member} onReply={setReplyTo} onChanged={reload} setNote={setNote} />
            ))}
          </ul>
        )
      ) : (
        <Loading status={comments.status} />
      )}
      {member && p.mine !== undefined && (p.mine ? p.own_status === 'visible' && !p.withdrawn : true) && (
        <div class="card" data-testid="comment-composer">
          {replyTo && (
            <p class="muted" data-testid="replying-to">
              {t('m9.replying')}{' '}
              <button type="button" class="btn secondary small" onClick={() => setReplyTo(null)}>
                {t('m9.cancel')}
              </button>
            </p>
          )}
          <label class="field">
            <textarea data-testid="comment-text" aria-label={t('m9.comment.placeholder')} placeholder={t('m9.comment.placeholder')} maxLength={300} value={text} onInput={(e) => setText(e.currentTarget.value)} />
          </label>
          <button type="button" class={pending ? 'btn is-pending' : 'btn'} data-testid="comment-send" aria-busy={pending} disabled={pending || text.trim().length === 0} onClick={() => void comment()}>
            {pending && <span class="spinner" aria-hidden="true" />}
            <span>{t('m9.comment.send')}</span>
          </button>
        </div>
      )}
      {!member && (
        <p class="muted" data-testid="guest-hint">
          {t('m9.guestHint')}
        </p>
      )}
    </>
  );
}
