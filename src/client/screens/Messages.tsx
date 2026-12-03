// M08 Batch 3: 消息 — the unified inbox (聊天 / 消息请求), the member directory and the block list.
// The inbox is the server's union of two independently authorized lists; booking items carry no handle or
// name and social items no booking data (§C.1). No message previews. Every read and write goes through
// messaging.ts (identity-bound; stale answers discarded). All user-supplied text renders as plain text.
import { useEffect, useState } from 'preact/hooks';
import { takeRequestTarget } from '../community.ts';
import { useI18n } from '../i18n.ts';
import { messagingErrorKey, readOnlyKey } from '../messages.ts';
import { type BlockList, bodyLength, BODY_MAX, type Declined, type Inbox, type Members, mutate, newClientMsgId, useMsgLive } from '../messaging.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';

type Segment = 'chats' | 'requests' | 'members' | 'blocked';

function SignIn() {
  const { t } = useI18n();
  return (
    <div class="card" data-testid="messages-sign-in">
      <p>{t('messages.signIn')}</p>
    </div>
  );
}

function Neutral({ status }: { status: number | 'neutral' | null }) {
  const { t } = useI18n();
  if (status === null) return <p class="muted">{t('common.loading')}</p>;
  return <p class="error">{t(status === 'neutral' ? 'error.msg.neutral' : status === 0 ? 'error.offline' : 'common.loadError')}</p>;
}

function Chats() {
  const { t } = useI18n();
  const live = useMsgLive<Inbox>('/api/messages/inbox');
  if (live.status !== 200 || !live.data) return <Neutral status={live.status} />;
  const list = live.data.conversations;
  if (list.length === 0) return <div class="card empty" data-testid="chats-empty"><p>{t('messages.empty.chats')}</p></div>;
  return (
    <div class="card" data-testid="chat-list">
      {list.map((c) => (
        <a class="list-item" key={c.thread_id} href={hrefFor('conversation', c.thread_id)} data-testid="chat-item" data-kind={c.kind} data-thread={c.thread_id}>
          <span>
            <strong>{c.title}</strong>
            <small>{t(c.kind === 'booking' ? 'messages.kind.booking' : 'messages.kind.social')}</small>
            {c.unread > 0 && <small class="unread" data-testid="chat-unread">{t('messages.unread', { n: c.unread })}</small>}
            {!c.can_send && <small class="muted">{t(readOnlyKey(c.read_only_reason))}</small>}
          </span>
          <span class="chevron">›</span>
        </a>
      ))}
    </div>
  );
}

function Requests() {
  const { t } = useI18n();
  const inbox = useMsgLive<Inbox>('/api/messages/inbox');
  const declined = useMsgLive<Declined>('/api/messages/requests?status=declined');
  const [error, setError] = useState<string | null>(null);
  if (inbox.status !== 200 || !inbox.data) return <Neutral status={inbox.status} />;
  const { incoming, outgoing } = inbox.data.requests;
  async function reconsider(threadId: string, version: number) {
    setError(null);
    const r = await mutate<{ thread: { id: string } }>(`/api/messages/threads/${threadId}/reconsider`, { expected_version: version });
    if (r.kind !== 'done') return;
    if (r.status === 200) location.hash = hrefFor('conversation', threadId);
    else setError(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
  }
  return (
    <>
      <h2 class="section-title">{t('messages.incoming')}</h2>
      <div class="card" data-testid="requests-incoming">
        {incoming.length === 0 ? <p class="muted">{t('messages.none')}</p> : incoming.map((r) => (
          <a class="list-item" key={r.thread_id} href={hrefFor('conversation', r.thread_id)} data-testid="incoming-item">
            <span><strong>{r.from_name}</strong></span>
            <span class="chevron">›</span>
          </a>
        ))}
      </div>
      <h2 class="section-title">{t('messages.outgoing')}</h2>
      <div class="card" data-testid="requests-outgoing">
        {outgoing.length === 0 ? <p class="muted">{t('messages.none')}</p> : outgoing.map((r) => (
          <a class="list-item" key={r.thread_id} href={hrefFor('conversation', r.thread_id)} data-testid="outgoing-item">
            <span>
              <strong>{r.to_name}</strong>
              <small>{t(r.status === 'pending' ? 'messages.status.pending' : 'messages.status.not_accepted')}</small>
            </span>
            <span class="chevron">›</span>
          </a>
        ))}
      </div>
      <h2 class="section-title">{t('messages.declined')}</h2>
      <div class="card" data-testid="requests-declined">
        {declined.status !== 200 || !declined.data || declined.data.declined.length === 0 ? <p class="muted">{t('messages.none')}</p> : declined.data.declined.map((r) => (
          <div class="row" key={r.thread_id} data-testid="declined-item">
            <span>{r.from_name}</span>
            <button type="button" class="btn secondary small" onClick={() => void reconsider(r.thread_id, r.version)}>
              {t('messages.reconsider')}
            </button>
          </div>
        ))}
      </div>
      {error && <p class="error" role="alert">{error}</p>}
    </>
  );
}

function MemberDirectory({ prefill, onPrefillUsed }: { prefill: string | null; onPrefillUsed: () => void }) {
  const { t } = useI18n();
  const live = useMsgLive<Members>('/api/messages/members');
  const [to, setTo] = useState<string | null>(null);
  // M09 (OD-M9-B3-T0 G3): a community-profile preselection is applied once, and only if the handle is in this
  // freshly authorized directory and not blocked by the viewer. It never sends anything.
  const [prefillDone, setPrefillDone] = useState(false);
  useEffect(() => {
    if (prefillDone || live.status !== 200 || !live.data) return;
    setPrefillDone(true);
    onPrefillUsed(); // single use: a later visit to this segment does not preselect again
    const m = prefill ? live.data.members.find((x) => x.handle === prefill) : undefined;
    if (m && !m.blocked_by_me) setTo(m.handle);
  }, [live.status, live.data, prefill, prefillDone, onPrefillUsed]);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (live.status !== 200 || !live.data) return <Neutral status={live.status} />;
  async function request() {
    if (!to || pending) return;
    if (bodyLength(text) === 0 || bodyLength(text) > BODY_MAX) return setNote(t('conv.tooLong'));
    setPending(true);
    setNote(null);
    const r = await mutate<{ thread_id: string }>('/api/messages/requests', { to, body: text, client_msg_id: newClientMsgId() });
    setPending(false);
    if (r.kind === 'unavailable') return setNote(t('error.msg.neutral')); // the text stays; nothing was sent (review M2)
    if (r.kind !== 'done') return;
    if (r.status === 201 || r.status === 200) {
      setText('');
      setNote(t('messages.request.sent'));
    } else setNote(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
  }
  async function toggleBlock(handle: string, blocked: boolean) {
    const r = await mutate(blocked ? `/api/messages/blocks/${handle}/lift` : '/api/messages/blocks', blocked ? {} : { handle });
    if (r.kind === 'done' && r.status !== 200) setNote(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
    live.reload();
  }
  return (
    <>
      <p class="muted">{t('messages.members.hint')}</p>
      <div class="card" data-testid="member-list">
        {live.data.members.map((m) => (
          <div class="row" key={m.handle} data-testid="member-item">
            <label>
              <input type="radio" name="to" checked={to === m.handle} disabled={m.blocked_by_me} onChange={() => setTo(m.handle)} /> {m.display_name}
              {m.blocked_by_me && <small class="muted"> · {t('messages.blockedByMe')}</small>}
            </label>
            <button type="button" class="btn secondary small" data-testid="member-block" onClick={() => void toggleBlock(m.handle, m.blocked_by_me)}>
              {t(m.blocked_by_me ? 'messages.unblock' : 'messages.block')}
            </button>
          </div>
        ))}
      </div>
      <label class="field">
        <textarea data-testid="request-text" aria-label={t('conv.placeholder')} value={text} maxLength={2000} placeholder={t('conv.placeholder')} onInput={(e) => setText(e.currentTarget.value)} />
      </label>
      <button type="button" class="btn" data-testid="request-send" disabled={!to || pending} onClick={() => void request()}>
        {t('messages.request.send')}
      </button>
      {note && <p class="notice" role="status" data-testid="request-note">{note}</p>}
    </>
  );
}

function Blocked() {
  const { t } = useI18n();
  const live = useMsgLive<BlockList>('/api/messages/blocks');
  if (live.status !== 200 || !live.data) return <Neutral status={live.status} />;
  async function lift(handle: string) {
    await mutate(`/api/messages/blocks/${handle}/lift`, {});
    live.reload();
  }
  return (
    <div class="card" data-testid="block-list">
      {live.data.blocked.length === 0 ? <p class="muted">{t('messages.blocked.empty')}</p> : live.data.blocked.map((b) => (
        <div class="row" key={b.handle} data-testid="blocked-item">
          <span>{b.display_name}</span>
          <button type="button" class="btn secondary small" onClick={() => void lift(b.handle)}>
            {t('messages.unblock')}
          </button>
        </div>
      ))}
    </div>
  );
}

/** M09 (§F.3): the 消息 tab's 对话 | 通知 segment control (通知 is its own route, #/notifications). */
export function MessagesSegments({ current }: { current: 'conversations' | 'notifications' }) {
  const { t } = useI18n();
  return (
    <div class="seg" data-testid="messages-top-seg">
      <a href="#/messages" aria-current={current === 'conversations' ? 'page' : undefined} class={current === 'conversations' ? 'seg-item active' : 'seg-item'} data-testid="top-seg-conversations">
        {t('m9.seg.conversations')}
      </a>
      <a href="#/notifications" aria-current={current === 'notifications' ? 'page' : undefined} class={current === 'notifications' ? 'seg-item active' : 'seg-item'} data-testid="top-seg-notifications">
        {t('m9.seg.notifications')}
      </a>
    </div>
  );
}

export function Messages({ session }: ScreenProps) {
  const { t } = useI18n();
  const [prefill, setPrefill] = useState(takeRequestTarget);
  const [segment, setSegment] = useState<Segment>(prefill ? 'members' : 'chats');
  if (!session.actingPersonaId) return <SignIn />;
  const SEGMENTS: [Segment, Parameters<typeof t>[0]][] = [
    ['chats', 'messages.seg.chats'],
    ['requests', 'messages.seg.requests'],
    ['members', 'messages.seg.members'],
    ['blocked', 'messages.seg.blocked'],
  ];
  return (
    <>
      <MessagesSegments current="conversations" />
      <div class="seg">
        {SEGMENTS.map(([s, key]) => (
          <button key={s} type="button" aria-pressed={segment === s} class={segment === s ? 'seg-item active' : 'seg-item'} data-testid={`seg-${s}`} onClick={() => setSegment(s)}>
            {t(key)}
          </button>
        ))}
      </div>
      {segment === 'chats' && <Chats />}
      {segment === 'requests' && <Requests />}
      {segment === 'members' && <MemberDirectory prefill={prefill} onPrefillUsed={() => setPrefill(null)} />}
      {segment === 'blocked' && <Blocked />}
    </>
  );
}
