// M08 Batch 3: 消息 — the unified inbox (聊天 / 消息请求), the member directory and the block list.
// The inbox is the server's union of two independently authorized lists; booking items carry no handle or
// name and social items no booking data (§C.1). No message previews. Every read and write goes through
// messaging.ts (identity-bound; stale answers discarded). All user-supplied text renders as plain text.
// VI-2C (AUTH-VI-2C): presentation only — single-line scrolling segments, avatar rows, unread pills and a
// synchronous in-flight guard on every write; the same reads, writes, test ids and accessible names.
import { useEffect, useState } from 'preact/hooks';
import { takeRequestTarget } from '../community.ts';
import { useI18n } from '../i18n.ts';
import { messagingErrorKey, readOnlyKey } from '../messages.ts';
import { type BlockList, bodyLength, BODY_MAX, type Declined, type Inbox, type Members, mutate, newClientMsgId, useMsgLive } from '../messaging.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Icon } from '../components/Icon.tsx';
import { Busy, EmptyState, InboxRow, PersonRow, PillRow, revealFocused, ThreadAvatar, useInFlight } from './messagingViews.tsx';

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
  if (list.length === 0) return <EmptyState icon="chat" text={t('messages.empty.chats')} testId="chats-empty" />;
  return (
    <div class="card chat-list" data-testid="chat-list">
      {list.map((c) => (
        <InboxRow
          key={c.thread_id}
          href={hrefFor('conversation', c.thread_id)}
          title={c.title}
          booking={c.kind === 'booking'}
          kindLabel={t(c.kind === 'booking' ? 'messages.kind.booking' : 'messages.kind.social')}
          unread={c.unread}
          unreadLabel={t('messages.unread', { n: c.unread })}
          readOnly={c.can_send ? null : t(readOnlyKey(c.read_only_reason))}
          attrs={{ 'data-testid': 'chat-item', 'data-kind': c.kind, 'data-thread': c.thread_id }}
        />
      ))}
    </div>
  );
}

function Requests() {
  const { t } = useI18n();
  const inbox = useMsgLive<Inbox>('/api/messages/inbox');
  const declined = useMsgLive<Declined>('/api/messages/requests?status=declined');
  const [error, setError] = useState<string | null>(null);
  const guard = useInFlight();
  if (inbox.status !== 200 || !inbox.data) return <Neutral status={inbox.status} />;
  const { incoming, outgoing } = inbox.data.requests;
  const reconsider = (threadId: string, version: number) =>
    guard.run(async () => {
      setError(null);
      const r = await mutate<{ thread: { id: string } }>(`/api/messages/threads/${threadId}/reconsider`, { expected_version: version });
      if (r.kind !== 'done') return;
      if (r.status === 200) location.hash = hrefFor('conversation', threadId);
      else setError(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
    });
  return (
    <>
      <h2 class="section-title">{t('messages.incoming')}</h2>
      <div class="card chat-list" data-testid="requests-incoming">
        {incoming.length === 0 ? <p class="muted">{t('messages.none')}</p> : incoming.map((r) => (
          <PersonRow key={r.thread_id} name={r.from_name} href={hrefFor('conversation', r.thread_id)} testId="incoming-item" status={<small>{beijingTime(r.at)}</small>} />
        ))}
      </div>
      <h2 class="section-title">{t('messages.outgoing')}</h2>
      <div class="card chat-list" data-testid="requests-outgoing">
        {outgoing.length === 0 ? <p class="muted">{t('messages.none')}</p> : outgoing.map((r) => (
          <PersonRow
            key={r.thread_id}
            name={r.to_name}
            href={hrefFor('conversation', r.thread_id)}
            testId="outgoing-item"
            status={<small class={r.status === 'pending' ? 'status-pill' : 'status-pill quiet'}>{t(r.status === 'pending' ? 'messages.status.pending' : 'messages.status.not_accepted')}</small>}
          />
        ))}
      </div>
      <h2 class="section-title">{t('messages.declined')}</h2>
      <div class="card chat-list" data-testid="requests-declined">
        {declined.status !== 200 || !declined.data || declined.data.declined.length === 0 ? <p class="muted">{t('messages.none')}</p> : declined.data.declined.map((r) => (
          <PersonRow key={r.thread_id} name={r.from_name} testId="declined-item">
            <button type="button" class="btn secondary compact" disabled={guard.busy} aria-busy={guard.busy} onClick={() => void reconsider(r.thread_id, r.version)}>
              {guard.busy && <Busy />}
              {t('messages.reconsider')}
            </button>
          </PersonRow>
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
  const send = useInFlight();
  const block = useInFlight();
  if (live.status !== 200 || !live.data) return <Neutral status={live.status} />;
  const request = () =>
    send.run(async () => {
      if (!to) return;
      if (bodyLength(text) === 0 || bodyLength(text) > BODY_MAX) return setNote(t('conv.tooLong'));
      setNote(null);
      const r = await mutate<{ thread_id: string }>('/api/messages/requests', { to, body: text, client_msg_id: newClientMsgId() });
      if (r.kind === 'unavailable') return setNote(t('error.msg.neutral')); // the text stays; nothing was sent (review M2)
      if (r.kind !== 'done') return;
      if (r.status === 201 || r.status === 200) {
        setText('');
        setNote(t('messages.request.sent'));
      } else setNote(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
    });
  const toggleBlock = (handle: string, blocked: boolean) =>
    block.run(async () => {
      const r = await mutate(blocked ? `/api/messages/blocks/${handle}/lift` : '/api/messages/blocks', blocked ? {} : { handle });
      if (r.kind === 'done' && r.status !== 200) setNote(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
      live.reload();
    });
  const chosen = live.data.members.find((m) => m.handle === to) ?? null;
  return (
    <>
      <p class="muted">{t('messages.members.hint')}</p>
      <div class="card chat-list" data-testid="member-list">
        {live.data.members.map((m) => (
          <div class={to === m.handle ? 'list-item chat-row member-row selected' : 'list-item chat-row member-row'} key={m.handle} data-testid="member-item">
            <label class="member-pick">
              <input type="radio" name="to" checked={to === m.handle} disabled={m.blocked_by_me} onChange={() => setTo(m.handle)} />
              <ThreadAvatar name={m.display_name} />
              <span class="chat-main">
                <strong>{m.display_name}</strong>
                {m.blocked_by_me && <small class="muted">{t('messages.blockedByMe')}</small>}
              </span>
            </label>
            <button type="button" class="btn secondary compact" data-testid="member-block" disabled={block.busy} aria-busy={block.busy} onClick={() => void toggleBlock(m.handle, m.blocked_by_me)}>
              <Icon name="block" size={18} />
              {t(m.blocked_by_me ? 'messages.unblock' : 'messages.block')}
            </button>
          </div>
        ))}
      </div>
      <div class="card request-compose">
        <p class="request-to" data-testid="request-to">
          {chosen ? t('vi2c.to', { name: chosen.display_name }) : t('vi2c.to.none')}
        </p>
        <label class="field">
          <textarea data-testid="request-text" aria-label={t('conv.placeholder')} value={text} maxLength={2000} placeholder={t('conv.placeholder')} onInput={(e) => setText(e.currentTarget.value)} />
        </label>
        <CharCount n={bodyLength(text)} />
        <button type="button" class="btn" data-testid="request-send" disabled={!to || send.busy} aria-busy={send.busy} onClick={() => void request()}>
          {send.busy ? <Busy /> : <Icon name="send" size={20} />}
          {t('messages.request.send')}
        </button>
        {note && <p class="notice" role="status" data-testid="request-note">{note}</p>}
      </div>
    </>
  );
}

function Blocked() {
  const { t } = useI18n();
  const live = useMsgLive<BlockList>('/api/messages/blocks');
  const guard = useInFlight();
  if (live.status !== 200 || !live.data) return <Neutral status={live.status} />;
  const lift = (handle: string) =>
    guard.run(async () => {
      await mutate(`/api/messages/blocks/${handle}/lift`, {});
      live.reload();
    });
  if (live.data.blocked.length === 0) {
    return (
      <div data-testid="block-list">
        <EmptyState icon="block" text={t('messages.blocked.empty')} />
      </div>
    );
  }
  return (
    <div class="card chat-list" data-testid="block-list">
      {live.data.blocked.map((b) => (
        <PersonRow key={b.handle} name={b.display_name} testId="blocked-item">
          <button type="button" class="btn secondary compact" disabled={guard.busy} aria-busy={guard.busy} onClick={() => void lift(b.handle)}>
            {t('messages.unblock')}
          </button>
        </PersonRow>
      ))}
    </div>
  );
}

/** The live character count against the existing limit (the server stays authoritative). */
export function CharCount({ n }: { n: number }) {
  const { t } = useI18n();
  return (
    <small class={n > BODY_MAX ? 'char-count over' : 'char-count'} data-testid="char-count">
      <span aria-hidden="true">
        {n}/{BODY_MAX}
      </span>
      <span class="visually-hidden">{t('vi2c.counter', { n, max: BODY_MAX })}</span>
    </small>
  );
}

/** M09 (§F.3): the 消息 tab's 对话 | 通知 segment control (通知 is its own route, #/notifications). VI-2C: underline tabs. */
export function MessagesSegments({ current }: { current: 'conversations' | 'notifications' }) {
  const { t } = useI18n();
  return (
    <nav class="feed-tabs msg-top-tabs" aria-label={t('vi2c.top.aria')} data-testid="messages-top-seg">
      <a href="#/messages" aria-current={current === 'conversations' ? 'page' : undefined} class={current === 'conversations' ? 'feed-tab active' : 'feed-tab'} data-testid="top-seg-conversations">
        {t('m9.seg.conversations')}
      </a>
      <a href="#/notifications" aria-current={current === 'notifications' ? 'page' : undefined} class={current === 'notifications' ? 'feed-tab active' : 'feed-tab'} data-testid="top-seg-notifications">
        {t('m9.seg.notifications')}
      </a>
    </nav>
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
      <PillRow label={t('vi2c.seg.aria')}>
        {SEGMENTS.map(([s, key]) => (
          <button key={s} type="button" aria-pressed={segment === s} class={segment === s ? 'filter-chip selected' : 'filter-chip'} data-testid={`seg-${s}`} onClick={() => setSegment(s)} onFocus={revealFocused}>
            {t(key)}
          </button>
        ))}
      </PillRow>
      {segment === 'chats' && <Chats />}
      {segment === 'requests' && <Requests />}
      {segment === 'members' && <MemberDirectory prefill={prefill} onPrefillUsed={() => setPrefill(null)} />}
      {segment === 'blocked' && <Blocked />}
    </>
  );
}
