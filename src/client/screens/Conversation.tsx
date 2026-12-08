// M08 Batch 3: one conversation (social or booking) and the booking-chat entry.
// - Message text is rendered as plain text only (a text node; `white-space: pre-wrap` keeps line breaks;
//   no HTML, markdown or automatic links).
// - Booking threads show role labels only (never names, handles or ids), no read receipts, the non-binding
//   banner, a link to the booking's existing structured controls and, for an accountless recipient, the
//   explanation that she is not part of the chat.
// - Sending: each message gets a client_msg_id ONCE and the identity capture of the moment it was written;
//   a retry reuses both (exact replay), so a retry is never re-bound to a newer identity. Every identity
//   change remounts this screen (App), discarding drafts, pending sends, retries and loaded pages.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { type Capture, capture, isCurrent, requestResync } from '../identity.ts';
import { useI18n } from '../i18n.ts';
import { messagingErrorKey, readOnlyKey, roleKey } from '../messages.ts';
import { type BookingThread, bodyLength, BODY_MAX, type Message, mutate, newClientMsgId, readOnce, REPORT_CATEGORIES, type ThreadView, useMsgLive } from '../messaging.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { Icon } from '../components/Icon.tsx';
import { CharCount } from './Messages.tsx';
import { Bubble, Busy, clockOf, DaySeparator, dayOf, ThreadHeader, useInFlight } from './messagingViews.tsx';
import { PolicyLink } from './Policy.tsx';

// VI-2C (AUTH-VI-2C): presentation of the same thread. A failed send is `refused` (the server answered with a
// definite 4xx, or nothing was sent) or `uncertain` (no definite answer: network loss, a missing body or a 5xx);
// both keep the accepted `data-state="failed"` and the exact-replay retry, but only `refused` reads as not sent.
type Outgoing = { cmid: string; body: string; cap: Capture; state: 'sending' | 'failed'; outcome?: 'refused' | 'uncertain' };
const errOf = (data: unknown) => (data as { error?: string } | null)?.error;

function Banner({ view }: { view: ThreadView }) {
  const { t } = useI18n();
  if (view.thread.kind !== 'booking') return null;
  const labels = view.members.map((m) => m.label);
  const accountless = labels.includes('family_manager') && !labels.includes('recipient') && !labels.includes('requester_self');
  return (
    <div class="chat-banner" data-testid="chat-banner">
      <p class="chat-banner-text">
        <Icon name="calendar" size={20} />
        <span>{t('conv.banner')}</span>
      </p>
      {view.thread.booking_id && (
        <a class="btn secondary compact" href={hrefFor('booking', view.thread.booking_id)} data-testid="chat-to-booking">
          {t('conv.toBooking')}
        </a>
      )}
      {accountless && <p class="muted" data-testid="chat-accountless">{t('conv.accountless')}</p>}
    </div>
  );
}

function ReportSheet({ threadId, messageId, onClose }: { threadId: string; messageId: string; onClose: () => void }) {
  const { t } = useI18n();
  const [category, setCategory] = useState<string>(REPORT_CATEGORIES[0]);
  const [note, setNote] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const guard = useInFlight();
  const submit = () => guard.run(async () => {
    const r = await mutate(`/api/messages/threads/${threadId}/messages/${messageId}/report`, { category });
    if (r.kind === 'unavailable') {
      requestResync();
      return setNote(t('error.msg.neutral')); // kept open: nothing was sent (review M2)
    }
    if (r.kind !== 'done') return onClose();
    if (r.status === 201) setDone(true);
    else setNote(t(messagingErrorKey(r.status, errOf(r.data))));
  });
  return (
    <div class="card report-sheet" role="dialog" aria-modal="true" aria-label={t('conv.reportTitle')} data-testid="report-sheet">
      <h3>{t('conv.reportTitle')}</h3>
      {done ? (
        <p class="notice" data-testid="report-done">{t('conv.reportDone')}</p>
      ) : (
        <>
          {REPORT_CATEGORIES.map((c) => (
            <label class="report-option" key={c}>
              <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
              <span>{t(`report.cat.${c}` as Parameters<typeof t>[0])}</span>
            </label>
          ))}
          {note && <p class="error" role="alert">{note}</p>}
          <button type="button" class="btn" data-testid="report-submit" disabled={guard.busy} aria-busy={guard.busy} onClick={() => void submit()}>
            {guard.busy ? <Busy /> : <Icon name="flag" size={20} />}
            {t('conv.report')}
          </button>
        </>
      )}
      <button type="button" class="btn secondary" onClick={onClose}>
        {t('conv.cancel')}
      </button>
    </div>
  );
}

function MessageRow({ m, view, onReport }: { m: Message; view: ThreadView; onReport: (id: string) => void }) {
  const { t } = useI18n();
  // Booking threads: role labels only. Social threads: the other party's (authorized) name; my own carries none.
  const sender = view.thread.kind === 'booking' ? t(roleKey(m.sender_label)) : m.mine ? '' : m.sender_label;
  const read = view.thread.kind === 'social' && m.mine && view.counterpart_read_seq !== null && view.counterpart_read_seq >= m.seq;
  return (
    <Bubble
      mine={m.mine}
      seq={m.seq}
      sender={sender}
      body={m.body}
      meta={
        <>
          <time dateTime={m.at}>{clockOf(m.at)}</time>
          {read && <span data-testid="msg-read"> · {t('conv.read')}</span>}
        </>
      }
      actions={
        !m.mine && (
          <button type="button" class="msg-action" data-testid="msg-report" onClick={() => onReport(m.id)}>
            <Icon name="flag" size={18} />
            {t('conv.report')}
          </button>
        )
      }
    />
  );
}

export function Conversation({ threadId }: ScreenProps & { threadId: string }) {
  const { t } = useI18n();
  const live = useMsgLive<ThreadView>(threadId ? `/api/messages/threads/${threadId}` : null);
  const [older, setOlder] = useState<Message[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [outbox, setOutbox] = useState<Outgoing[]>([]);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null); // the polite live-region text (sent / not sent)
  const marked = useRef(0);
  // VI-2C: synchronous guards. `draftRef` is the draft as typed, so a second click in the same tick finds it
  // already taken and sends nothing; `flying` holds the client ids whose request is in flight (one per retry).
  const draftRef = useRef('');
  const flying = useRef(new Set<string>());
  const transitions = useInFlight();
  const blocking = useInFlight();
  const older$ = useInFlight();

  const view = live.status === 200 ? live.data : null;
  const lastSeq = view?.messages.at(-1)?.seq ?? 0;
  useEffect(() => {
    // Marked read only while the user can see the page (review L8), and recorded only once the server
    // accepted it, so a refused or unavailable mark is retried on the next poll (review M2).
    if (!view || lastSeq <= marked.current || document.visibilityState !== 'visible') return;
    void mutate(`/api/messages/threads/${threadId}/read`, { seq: lastSeq }).then((r) => {
      if (r.kind === 'done' && r.status === 200) marked.current = Math.max(marked.current, lastSeq);
    });
  }, [lastSeq, view !== null, live.status]);

  if (!threadId || live.status === 404 || live.status === 403) {
    return <div class="card" data-testid="conv-unavailable"><p>{t('conv.unavailable')}</p><a class="btn secondary" href="#/messages">{t('tab.messages')}</a></div>;
  }
  if (live.status === 401) return <div class="card" data-testid="messages-sign-in"><p>{t('messages.signIn')}</p></div>;
  if (!view) return <p class={live.status === null ? 'muted' : 'error'}>{t(live.status === null ? 'common.loading' : live.status === 'neutral' ? 'error.msg.neutral' : 'common.loadError')}</p>;

  const loadOlder = () =>
    older$.run(async () => {
      const first = older[0]?.seq ?? view!.messages[0]?.seq;
      if (!first) return;
      const r = await readOnce<ThreadView>(`/api/messages/threads/${threadId}?before_seq=${first}`);
      if (!r || r.status !== 200 || !r.data) return;
      setOlder((prev) => [...r.data!.messages, ...prev]);
      setOlderMore(r.data.has_more);
    });

  async function deliver(o: Outgoing) {
    if (flying.current.has(o.cmid)) return; // a second activation of the same retry: nothing more is sent
    flying.current.add(o.cmid);
    try {
      await deliverOnce(o);
    } finally {
      flying.current.delete(o.cmid);
    }
  }
  async function deliverOnce(o: Outgoing) {
    // A capture taken before the identity was established (no server token yet) may adopt the token of the
    // SAME identity generation; a capture from an earlier generation is never re-bound (it is stale).
    const cap = o.cap.server === null && isCurrent(o.cap) ? capture() : o.cap;
    const item = { ...o, cap };
    setOutbox((list) => list.map((x) => (x.cmid === o.cmid ? { ...item, state: 'sending', outcome: undefined } : x)));
    setSaid(null);
    const r = await mutate(`/api/messages/threads/${threadId}/messages`, { body: o.body, client_msg_id: o.cmid }, cap);
    if (r.kind === 'unavailable' && isCurrent(cap)) {
      // Nothing was sent; the text is kept as a failed item for an exact retry (review M2).
      setOutbox((list) => list.map((x) => (x.cmid === o.cmid ? { ...item, state: 'failed', outcome: 'refused' } : x)));
      setNote(t('error.msg.neutral'));
      setSaid(t('vi2c.send.failed'));
      return requestResync();
    }
    if (r.kind !== 'done') return setOutbox((list) => list.filter((x) => x.cmid !== o.cmid)); // stale identity: dropped, never re-bound
    if (r.status === 201 || r.status === 200) {
      // Success only on the server's confirmation; the bubble becomes the stored message on the reread.
      setOutbox((list) => list.filter((x) => x.cmid !== o.cmid));
      setSaid(t('vi2c.send.sent'));
      live.reload();
    } else {
      // No definite answer (network loss, a missing body, a 5xx) is "uncertain", never "rejected".
      const uncertain = r.status <= 0 || r.status >= 500;
      setOutbox((list) => list.map((x) => (x.cmid === o.cmid ? { ...x, state: 'failed', outcome: uncertain ? 'uncertain' : 'refused' } : x)));
      setSaid(t(uncertain ? 'vi2c.send.uncertain' : 'vi2c.send.failed'));
      if (r.status !== 0 && r.status < 500) setNote(t(messagingErrorKey(r.status, errOf(r.data))));
    }
  }
  function send() {
    const text = draftRef.current;
    const n = bodyLength(text);
    // A repeated tap on a just-sent message (before or after the re-render) sends nothing and shows no error.
    if (n === 0 && (bodyLength(draft) > 0 || outbox.some((o) => o.state === 'sending'))) return;
    if (n === 0 || n > BODY_MAX) return setNote(t('conv.tooLong'));
    setNote(null);
    const o: Outgoing = { cmid: newClientMsgId(), body: text, cap: capture(), state: 'sending' };
    draftRef.current = '';
    setDraft('');
    setOutbox((list) => [...list, o]);
    void deliver(o);
  }
  const transition = (action: 'accept' | 'decline' | 'reconsider') =>
    transitions.run(async () => {
      const r = await mutate(`/api/messages/threads/${threadId}/${action}`, { expected_version: view!.thread.version });
      if (r.kind === 'done' && r.status !== 200) setNote(t(messagingErrorKey(r.status, errOf(r.data))));
      live.reload();
    });
  const blockCounterpart = () =>
    blocking.run(async () => {
      if (!view?.thread.counterpart_handle) return;
      await mutate('/api/messages/blocks', { handle: view.thread.counterpart_handle });
      live.reload();
    });

  const status = view.thread.status;
  const booking = view.thread.kind === 'booking';
  const all = [...older, ...view.messages];
  const rows: ComponentChildren[] = [];
  let day = '';
  for (const m of all) {
    const d = dayOf(m.at);
    if (d && d !== day) rows.push(<DaySeparator key={`day-${d}`} date={d} />);
    day = d || day;
    rows.push(<MessageRow key={m.id} m={m} view={view} onReport={setReporting} />);
  }
  return (
    <>
      <ThreadHeader
        title={view.thread.title}
        booking={booking}
        kindLabel={t(booking ? 'messages.kind.booking' : 'messages.kind.social')}
        roles={booking ? view.members.map((m) => t(roleKey(m.label))).join(' · ') : null}
      />
      <Banner view={view} />
      {status === 'pending_incoming' && (
        <div class="card callout-card" data-testid="conv-incoming">
          <p>{t('conv.pendingIncoming')}</p>
          <div class="btn-pair">
            <button type="button" class="btn" data-testid="conv-accept" disabled={transitions.busy} aria-busy={transitions.busy} onClick={() => void transition('accept')}>
              {transitions.busy && <Busy />}
              {t('conv.accept')}
            </button>
            <button type="button" class="btn secondary" data-testid="conv-decline" disabled={transitions.busy} onClick={() => void transition('decline')}>
              {t('conv.decline')}
            </button>
          </div>
        </div>
      )}
      {status === 'pending_outgoing' && <p class="callout" data-testid="conv-outgoing">{t('conv.pendingOutgoing')}</p>}
      {status === 'not_accepted' && <p class="callout" data-testid="conv-not-accepted">{t('conv.notAccepted')}</p>}
      {status === 'declined_by_me' && (
        <div class="card callout-card" data-testid="conv-declined">
          <p>{t('conv.declinedByMe')}</p>
          <button type="button" class="btn" data-testid="conv-reconsider" disabled={transitions.busy} aria-busy={transitions.busy} onClick={() => void transition('reconsider')}>
            {transitions.busy && <Busy />}
            {t('messages.reconsider')}
          </button>
        </div>
      )}
      {(older.length > 0 ? olderMore : view.has_more) && (
        <button type="button" class="btn secondary compact conv-older" data-testid="conv-older" disabled={older$.busy} aria-busy={older$.busy} onClick={() => void loadOlder()}>
          {older$.busy && <Busy />}
          {t('conv.older')}
        </button>
      )}
      <ul class="msg-list" data-testid="msg-list">
        {rows}
        {outbox.map((o) => (
          <Bubble
            key={o.cmid}
            mine
            sender=""
            body={o.body}
            outbox={{ state: o.state, outcome: o.outcome ?? 'pending' }}
            meta={
              o.state === 'sending' ? (
                <span class="msg-state">
                  <span class="spinner" aria-hidden="true" />
                  {t('conv.sending')}
                </span>
              ) : (
                <span class={o.outcome === 'uncertain' ? 'msg-state uncertain' : 'msg-state failed'}>{t(o.outcome === 'uncertain' ? 'vi2c.send.uncertain' : 'conv.failed')}</span>
              )
            }
            actions={
              o.state === 'failed' && (
                <button type="button" class="msg-action" data-testid="outbox-retry" onClick={() => void deliver(o)}>
                  {t('conv.retry')}
                </button>
              )
            }
          />
        ))}
      </ul>
      <p class="visually-hidden" role="status" data-testid="conv-said">
        {said}
      </p>
      {reporting && <ReportSheet threadId={threadId} messageId={reporting} onClose={() => setReporting(null)} />}
      {view.can_send ? (
        <div class="composer" data-testid="composer">
          <div class="composer-row">
            <textarea
              data-testid="composer-text"
              aria-label={t('conv.placeholder')}
              value={draft}
              maxLength={2000}
              rows={1}
              placeholder={t('conv.placeholder')}
              onInput={(e) => {
                draftRef.current = e.currentTarget.value;
                setDraft(e.currentTarget.value);
              }}
            />
            <button type="button" class="btn composer-send" data-testid="composer-send" aria-label={t('conv.send')} title={t('conv.send')} onClick={send}>
              <Icon name="send" size={22} />
            </button>
          </div>
          <CharCount n={bodyLength(draft)} />
        </div>
      ) : (
        <p class="callout muted-callout" data-testid="conv-read-only">{t(readOnlyKey(view.read_only_reason))}</p>
      )}
      {view.thread.kind === 'social' && view.thread.counterpart_handle && (
        <button type="button" class="btn secondary compact conv-block" data-testid="conv-block" disabled={blocking.busy} aria-busy={blocking.busy} onClick={() => void blockCounterpart()}>
          <Icon name="block" size={18} />
          {t('messages.block')}
        </button>
      )}
      {note && <p class="error" role="alert" data-testid="conv-note">{note}</p>}
      {/* M10 (Batch 3): the platform rules (booking chat only). */}
      {booking && <PolicyLink />}
    </>
  );
}

/** `#/booking-chat/<bk-id>`: opens the booking's thread, creating it only for a reader who may send now. */
export function BookingChat({ bookingId }: ScreenProps & { bookingId: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'unavailable' } | { kind: 'readOnly'; reason: string | null } | { kind: 'error'; key: Parameters<typeof t>[0] }>({ kind: 'loading' });
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!bookingId) return setState({ kind: 'unavailable' });
      const r = await readOnce<BookingThread>(`/api/messages/bookings/${bookingId}/thread`);
      if (!alive || !r) return;
      if (r.status !== 200 || !r.data) return setState(r.status === -1 ? { kind: 'error', key: 'error.msg.neutral' } : { kind: 'unavailable' });
      if (r.data.thread_id) return void (location.hash = hrefFor('conversation', r.data.thread_id));
      if (!r.data.can_send) return setState({ kind: 'readOnly', reason: r.data.read_only_reason });
      const c = await mutate<BookingThread>(`/api/messages/bookings/${bookingId}/thread`, {});
      if (!alive) return;
      if (c.kind === 'unavailable') {
        requestResync();
        return setState({ kind: 'error', key: 'error.msg.neutral' }); // never an endless "opening" (review M2)
      }
      if (c.kind !== 'done') return;
      if ((c.status === 201 || c.status === 200) && c.data?.thread_id) location.hash = hrefFor('conversation', c.data.thread_id);
      else setState({ kind: 'error', key: messagingErrorKey(c.status, errOf(c.data)) });
    })();
    return () => {
      alive = false;
    };
  }, [bookingId]);
  if (state.kind === 'loading') return <p class="muted">{t('bookingChat.opening')}</p>;
  if (state.kind === 'readOnly') return <div class="card" data-testid="booking-chat-read-only"><p>{t(readOnlyKey(state.reason))}</p></div>;
  if (state.kind === 'error') return <p class="error" role="alert">{t(state.key)}</p>;
  return <div class="card" data-testid="conv-unavailable"><p>{t('conv.unavailable')}</p></div>;
}
