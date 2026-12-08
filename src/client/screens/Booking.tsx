// M06 Batch 3 (T5): A01 booking screen (#/booking/<id>).
// - Shows only the caller's server projection (party or companion). Refreshes every ~3 s
//   (useLive); any 401/403/404 is final for this screen.
// - Buttons come only from the server's `actions_allowed` (R3); the server re-checks every action.
// - Uncertain writes (no response / 5xx) are never retried automatically; the screen re-reads.
// - FC-B3-3 payment: one UUIDv4 per unresolved attempt. "Check payment status" is a GET only;
//   "Retry original payment request" re-sends the SAME key and is offered only after an
//   authorized read shows the booking still pending and payable at the attempt's version.
//   No secure UUID → payment fails closed.
// - B3-R5 D3: the meeting detail is fetched only when the companion opens the sheet, kept only in
//   this component's state under an access token, and discarded on close, navigation, reset,
//   persona change, loss of availability or access; a late response for a stale token is dropped.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import {
  allowed,
  type BookingAction,
  type BookingView,
  type D3Token,
  d3MustClose,
  isBookingView,
  isCompanion,
  isMeetingDetail,
  isParty,
  isUncertain,
  type MeetingDetail,
  type PayAttempt,
  payPostOutcome,
  type PayReconcile,
  reconcilePay,
  sameToken,
  secureUuid,
} from '../booking.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { BookingBanner, bookingError, venueLabel } from './bookingViews.tsx';
import { hasM07, isOlder, type M07Booking } from '../visit.ts';
import { M10BookingPanel } from './RecurringPlan.tsx';
import { OpsBookingTools } from './OpsVisits.tsx';
import { VisitPanel } from './VisitPanel.tsx';
import { startText, yuan } from './negotiationViews.tsx';
import { Fact, useOrderText } from './orderViews.tsx';
import { Icon } from '../components/Icon.tsx';
import { categoryIcon } from './discoverViews.tsx';

type Simple = Exclude<BookingAction, 'pay'>;
const ENDPOINT: Record<Simple, { path: 'venue' | 'consent' | 'cancel'; decision?: string }> = {
  venue_accept: { path: 'venue', decision: 'accept' },
  venue_decline: { path: 'venue', decision: 'decline' },
  consent_grant: { path: 'consent', decision: 'grant' },
  consent_refuse: { path: 'consent', decision: 'refuse' },
  consent_withdraw: { path: 'consent', decision: 'withdraw' },
  cancel: { path: 'cancel' },
};
const DANGER: ReadonlySet<BookingAction> = new Set(['venue_decline', 'consent_refuse', 'consent_withdraw', 'cancel']);
type PayState = 'idle' | 'pending' | 'checking' | 'retry_allowed' | 'inconclusive' | 'no_secure_key';
let epochCounter = 0;
/**
 * FC-B3-3 (adversarial review): unresolved payment attempts survive leaving and reopening the
 * screen, so a later Pay can never mint a second key for the same unresolved attempt. In memory
 * only (never storage or the URL), keyed by persona and booking; holds only the key, the version
 * and the booking id; cleared on a reset (epoch change).
 */
const unresolved = new Map<string, PayAttempt>();
api.onEpochChange(() => {
  epochCounter++;
  unresolved.clear();
});

function Denied() {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid="bk-denied">
      <h2>{t('bk.denied.title')}</h2>
      <p>{t('bk.denied.body')}</p>
      <a class="btn secondary" href="#/bookings">
        {t('bk.list.title')}
      </a>
    </div>
  );
}

export function Booking({ bookingId, session, refreshSession }: ScreenProps & { bookingId: string }) {
  const { t, locale } = useI18n();
  const text = useOrderText();
  const live = useLive<BookingView>(`/api/bookings/${bookingId || '-'}`);
  const [own, setOwn] = useState<BookingView | null>(null);
  const [lost, setLost] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [confirming, setConfirming] = useState<BookingAction | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  // FC-B3-3: the unresolved payment attempt (its key never changes while unresolved).
  const attemptKey = `${session.actingPersonaId ?? ''}|${bookingId}`;
  const attempt = useRef<PayAttempt | null>(unresolved.get(attemptKey) ?? null);
  const setAttempt = (a: PayAttempt | null) => {
    attempt.current = a;
    if (a) unresolved.set(attemptKey, a);
    else unresolved.delete(attemptKey);
  };
  // A restored unresolved attempt starts locked: only "Check payment status" (a GET) is offered.
  const [payState, setPayState] = useState<PayState>(attempt.current ? 'inconclusive' : 'idle');
  // B3-R5: the D3 sheet and its access token.
  const [d3, setD3] = useState<MeetingDetail | null>(null);
  const [d3Token, setD3Token] = useState<D3Token | null>(null);
  const [d3Error, setD3Error] = useState(false);
  const d3Seq = useRef(0);
  const tokenRef = useRef<D3Token | null>(null);

  // A newer own result wins over an older poll (same ordering rule as M05: by version). M07 (Batch 4):
  // visit actions bump only visit.version, so the order is (booking version, visit version).
  const polled = live.status === 200 && isBookingView(live.data, bookingId) ? live.data : null;
  const view = own && (!polled || isOlder(polled, own)) ? own : polled;
  const current = { bookingId, persona: session.actingPersonaId, epoch: epochCounter };

  const closeD3 = () => {
    tokenRef.current = null;
    setD3Token(null);
    setD3(null);
    setD3Error(false);
  };
  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  useEffect(() => {
    if (own && polled && !isOlder(polled, own)) setOwn(null);
  }, [polled?.version, (polled as Partial<M07Booking> | null)?.visit?.version]);
  // B3-R5: discard D3 when the access context or the authorized projection no longer allows it.
  useEffect(() => {
    const detailAvailable = view && isCompanion(view) ? view.meeting_detail_available : view ? false : null;
    if (d3MustClose({ token: tokenRef.current, current, viewStatus: lost ? 404 : live.status, detailAvailable })) closeD3();
  });
  // Navigation away: the state is dropped with the component; only invalidate the token so a
  // late D3 response can never be applied.
  useEffect(
    () => () => {
      tokenRef.current = null;
    },
    [],
  );
  // FC-B3-3: an unresolved attempt also ends when the authorized live projection shows the
  // booking is no longer pending (paid elsewhere, cancelled, void). Read-only; never a write.
  useEffect(() => {
    const a = attempt.current;
    if (!a || !polled || polled.booking_id !== a.bookingId || polled.status === 'pending') return;
    if (payState === 'inconclusive' || payState === 'retry_allowed') {
      setAttempt(null);
      setPayState('idle');
    }
  }, [polled?.status, polled?.version, payState]);

  if (lost || live.status === 404 || live.status === 401 || live.status === 403) return <Denied />;
  if (live.status === null && !view) return <p class="muted">{t('common.loading')}</p>;
  if (!view) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const b = view;
  const payLocked = payState !== 'idle';
  const locked = pending || payState === 'pending' || payState === 'checking';

  async function refresh(): Promise<{ status: number; data: unknown }> {
    const res = await api.get<BookingView>(`/api/bookings/${b.booking_id}`);
    if (res.status === 200 && isBookingView(res.data, b.booking_id)) setOwn(res.data);
    else if (res.status === 401 || res.status === 403 || res.status === 404) setLost(true);
    return res;
  }

  async function act(action: Simple) {
    if (busy.current || locked) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const e = ENDPOINT[action];
      const body = e.decision ? { expectedVersion: b.version, decision: e.decision } : { expectedVersion: b.version };
      const res = await api.post<BookingView>(`/api/bookings/${b.booking_id}/${e.path}`, body);
      setConfirming(null);
      if (res.status === 200 && isBookingView(res.data, b.booking_id)) setOwn(res.data);
      else if (isUncertain(res.status) || res.status === 200) {
        setNotice('bk.uncertain.action'); // never retried: show the latest authorized state
        await refresh();
      } else if (res.status === 404 || res.status === 401) setLost(true);
      else {
        setError(bookingError(t, res.status, res.data));
        await refresh();
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function sendPay(a: PayAttempt) {
    setPayState('pending');
    const res = await api.post<BookingView>(`/api/bookings/${a.bookingId}/pay`, { expectedVersion: a.expectedVersion, idempotencyKey: a.key });
    const o = payPostOutcome(res.status, res.data, a);
    if (o.kind === 'paid') {
      setAttempt(null);
      setOwn(res.data as BookingView);
      setPayState('idle');
    } else if (o.kind === 'lost_access') {
      setAttempt(null);
      setLost(true);
    } else if (o.kind === 'refused') {
      setAttempt(null); // a definitive refusal ends the attempt
      setPayState('idle');
      setError(bookingError(t, res.status, res.data));
      await refresh();
    } else await checkPayment(a);
  }

  /** FC-B3-3: an authorized READ only. Never sends a payment. */
  async function checkPayment(a: PayAttempt | null = attempt.current) {
    if (!a) return;
    setPayState('checking');
    const res = await api.get<BookingView>(`/api/bookings/${a.bookingId}`);
    const r: PayReconcile = reconcilePay(a, res.status, res.data);
    if (r === 'paid') {
      setAttempt(null);
      setOwn(res.data as BookingView);
      setPayState('idle');
    } else if (r === 'lost_access') {
      setAttempt(null);
      setLost(true);
    } else {
      if (res.status === 200 && isBookingView(res.data, a.bookingId)) setOwn(res.data);
      setPayState(r);
    }
  }

  async function startPay() {
    if (busy.current || locked || payLocked) return; // double-submit and unresolved-attempt guard
    const key = secureUuid(globalThis.crypto, globalThis.isSecureContext === true);
    setConfirming(null);
    if (key === null) {
      setPayState('no_secure_key'); // fail closed: no Math.random fallback
      return;
    }
    busy.current = true;
    try {
      const a = { key, expectedVersion: b.version, bookingId: b.booking_id };
      setAttempt(a);
      await sendPay(a);
    } finally {
      busy.current = false;
    }
  }

  /** FC-B3-3: explicit user action; re-sends the ORIGINAL request with the SAME key. */
  async function retryOriginal() {
    const a = attempt.current;
    if (busy.current || !a || payState !== 'retry_allowed') return;
    busy.current = true;
    try {
      await sendPay(a);
    } finally {
      busy.current = false;
    }
  }

  async function openD3() {
    const token: D3Token = { ...current, seq: ++d3Seq.current };
    tokenRef.current = token;
    setD3Token(token);
    setD3(null);
    setD3Error(false);
    const res = await api.get<MeetingDetail>(`/api/bookings/${b.booking_id}/meeting-detail`);
    if (!sameToken(tokenRef.current, token)) return; // late response for an invalidated sheet: dropped
    if (res.status === 200 && isMeetingDetail(res.data, b.booking_id)) setD3(res.data);
    else setD3Error(true);
  }

  const btn = (a: BookingAction, primary = false) =>
    allowed(b, a) && (
      <button
        type="button"
        class={primary ? 'btn' : DANGER.has(a) ? 'btn secondary danger-quiet' : 'btn secondary'}
        disabled={locked || (a === 'pay' && payLocked)}
        onClick={() => (setError(null), setConfirming(a))}
        data-testid={`bk-${a.replace('_', '-')}`}
      >
        {t(`bk.action.${a}` as MessageKey)}
      </button>
    );

  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      <BookingBanner b={b} />
      {/* VI-2D (007J): the activity, the simulated amount, the facts, then each authoritative
          status on its own row. Nothing here is derived: every value is the server's projection. */}
      <div class="card vi2d-booking" data-testid="bk-terms">
        <div class="vi2d-head">
          <span class="disc-cat-icon large">
            <Icon name={categoryIcon(b.category)} size={32} />
          </span>
          <div class="vi2d-head-text">
            <h2>{codeLabel(t, 'category', b.category)}</h2>
          </div>
        </div>
        <div class="vi2d-amount">
          <span class="vi2d-amount-label">{t('vi2d.bk.amount')}</span>
          <strong class="price-figure" data-testid="bk-amount">
            {t('price.yuan', { yuan: yuan(b.amount_fen) })}
            <span class="vi2d-amount-note"> · {t('bk.simulatedShort')}</span>
          </strong>
        </div>
        <div class="vi2d-facts">
          <Fact icon="calendar" label={t('neg.terms.start')}>
            {startText(b.start_local)}
          </Fact>
          <Fact icon="clock" label={t('order.duration')}>
            {text.duration(b.duration_min)}
          </Fact>
          <Fact icon="pin" label={t('vi2d.bk.venue')} valueTestId="bk-venue">
            {venueLabel(locale, b)}
          </Fact>
        </div>
        {isParty(b) && (
          <>
            <div class="vi2d-parties">
              <p data-testid="bk-recipient">{t('bk.recipient', { name: b.recipient_display_name })}</p>
              <p>{t('bk.companion', { alias: b.companion_alias })}</p>
            </div>
            <h3 class="sub-title">{t('vi2d.bk.status')}</h3>
            <ul class="vi2d-status-list">
              <li class="vi2d-status" data-testid="bk-consent-status" data-status={b.consent_status}>
                <Icon name="people" size={20} />
                <span>{t(`bk.consent.${b.consent_status}` as MessageKey)}</span>
              </li>
              <li class="vi2d-status" data-testid="bk-payment-status" data-status={b.payment_status}>
                <Icon name="check" size={20} />
                <span>{t(`bk.payment.${b.payment_status}` as MessageKey)}</span>
              </li>
            </ul>
          </>
        )}
        {b.end_reason && (
          <p class="muted" data-testid="bk-end-reason" data-reason={b.end_reason}>
            {t(`bk.end.${b.end_reason}` as MessageKey)}
          </p>
        )}
      </div>
      {hasM07(b) && (
        <VisitPanel b={b} locked={locked} onView={(v) => setOwn(v)} onLost={() => setLost(true)} refresh={refresh} />
      )}
      {session.operator && hasM07(b) && b.status === 'confirmed' && <OpsBookingTools b={b} onChanged={refresh} />}
      {notice && (
        <p class="notice warn" role="status" data-testid="bk-notice">
          {t(notice)}
        </p>
      )}
      {error && !confirming && (
        <p class="error" role="alert" data-testid="bk-error">
          {error}
        </p>
      )}
      {payState !== 'idle' && payState !== 'pending' && (
        <div class="notice warn" role="status" data-testid="bk-pay-state" data-state={payState}>
          <p>{t(`bk.pay.${payState}` as MessageKey)}</p>
          {(payState === 'inconclusive' || payState === 'retry_allowed') && (
            <button type="button" class="btn secondary" onClick={() => void checkPayment()} data-testid="bk-pay-check">
              {t('bk.pay.check')}
            </button>
          )}
          {payState === 'retry_allowed' && (
            <button type="button" class="btn" onClick={() => void retryOriginal()} data-testid="bk-pay-retry">
              {t('bk.pay.retry')}
            </button>
          )}
        </div>
      )}
      {(allowed(b, 'consent_grant') || allowed(b, 'consent_refuse') || allowed(b, 'consent_withdraw')) && (
        <div class="card vi2d-consent" data-testid="bk-consent-card">
          <h2>{t('bk.consentCard.title')}</h2>
          <p class="muted">{t('bk.consentCard.body')}</p>
          <div class="btn-col">
            {btn('consent_grant', true)}
            {btn('consent_refuse')}
            {btn('consent_withdraw')}
          </div>
        </div>
      )}
      {/* Actions grouped by concern (venue, payment, then cancellation); each only when the server allows it. */}
      <div class="btn-col vi2d-actions" data-testid="bk-actions">
        {(allowed(b, 'venue_accept') || allowed(b, 'venue_decline')) && (
          <div class="vi2d-action-group" data-group="venue">
            <p class="vi2d-group-label">{t('vi2d.bk.group.venue')}</p>
            {btn('venue_accept', true)}
            {btn('venue_decline')}
          </div>
        )}
        {allowed(b, 'pay') && (
          <div class="vi2d-action-group" data-group="pay">
            <p class="vi2d-group-label">{t('vi2d.bk.group.pay')}</p>
            {btn('pay', true)}
          </div>
        )}
        {btn('cancel')}
      </div>
      {isCompanion(b) && b.meeting_detail_available && !d3Token && (
        <button type="button" class="btn secondary" onClick={() => void openD3()} data-testid="bk-d3-open">
          {t('bk.d3.open')}
        </button>
      )}
      {d3Token && (
        <div class="dialog-backdrop">
          <div class="card dialog" role="dialog" aria-modal="true" data-testid="bk-d3-sheet">
            <h2>{t('bk.d3.title')}</h2>
            <p class="muted">{t('bk.d3.fictional')}</p>
            {d3 ? (
              <>
                <p data-testid="bk-d3-name">{d3.recipient_display_name}</p>
                <p data-testid="bk-d3-detail">{locale === 'en' ? d3.detail_en : d3.detail_zh}</p>
              </>
            ) : d3Error ? (
              <p data-testid="bk-d3-unavailable">{t('bk.d3.unavailable')}</p>
            ) : (
              <p class="muted">{t('common.loading')}</p>
            )}
            <button type="button" class="btn secondary" onClick={closeD3} data-testid="bk-d3-close">
              {t('bk.d3.close')}
            </button>
          </div>
        </div>
      )}
      {/* M10 (Batch 3): review, book again and make recurring; each shown only when the server's own read allows it. */}
      {bookingId && <M10BookingPanel bookingId={bookingId} />}
      {/* M08 (Batch 3): entry to the booking chat; the server decides who may read, send or create it. */}
      {bookingId && (
        <a class="btn secondary" href={`#/booking-chat/${bookingId}`} data-testid="bk-chat-link">
          {t('bookingChat.open')}
        </a>
      )}
      <a class="btn secondary" href="#/bookings">
        {t('bk.list.title')}
      </a>
      {confirming && (
        <ActionConfirm
          title={t(`bk.confirm.${confirming}` as MessageKey)}
          confirmLabel={t(`bk.action.${confirming}` as MessageKey)}
          danger={DANGER.has(confirming)}
          pending={pending || payState === 'pending'}
          error={error}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void (confirming === 'pay' ? startPay() : act(confirming))}
        >
          <p>{t(confirming === 'pay' ? 'bk.confirm.payBody' : 'bk.confirm.body')}</p>
        </ActionConfirm>
      )}
    </>
  );
}
