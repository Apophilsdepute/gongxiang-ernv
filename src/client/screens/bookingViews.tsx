// M06 Batch 3 (T5): shared display pieces for the booking screens. Everything shown comes from the
// server's allowlisted projections (party / companion / OPS); a companion projection has no field
// for a requester or recipient identity, so none can be rendered. Codes are translated here.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import {
  badgeOf,
  type BookingBadge,
  type BookingOptions,
  type BookingSummary,
  type BookingView,
  canOfferBook,
  effectiveReason,
  isBookingView,
  isUncertain,
  optionDNote,
  summaryBadge,
} from '../booking.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import type { RequesterProposal } from '../negotiation.ts';
import { hrefFor } from '../router.ts';
import { startText, yuan } from './negotiationViews.tsx';
import { useOrderText } from './orderViews.tsx';
import { Icon } from '../components/Icon.tsx';
import { categoryIcon } from './discoverViews.tsx';
import { hasM07, visitStatusKey } from '../visit.ts';

type T = ReturnType<typeof useI18n>['t'];

const BADGE_CLASS: Record<BookingBadge, string> = {
  awaiting_venue: 'notice',
  awaiting_consent: 'notice',
  awaiting_payment: 'notice',
  stale: 'notice warn',
  confirmed: 'notice ok',
  in_window: 'notice ok',
  after_end: 'notice muted-notice',
  cancelled: 'notice warn',
  void: 'notice warn',
};
export const badgeText = (t: T, b: BookingBadge) => t(`bk.badge.${b}` as MessageKey);
/** VI-2D: the same server badge as a pill in list rows (presentation only). */
const PILL_CLASS: Record<BookingBadge, string> = {
  awaiting_venue: 'status-pill vi2d-pill',
  awaiting_consent: 'status-pill vi2d-pill',
  awaiting_payment: 'status-pill vi2d-pill',
  stale: 'status-pill vi2d-pill warn',
  confirmed: 'status-pill vi2d-pill ok',
  in_window: 'status-pill vi2d-pill ok',
  after_end: 'status-pill vi2d-pill quiet',
  cancelled: 'status-pill vi2d-pill warn',
  void: 'status-pill vi2d-pill warn',
};

/** The one status banner of a booking. */
export function BookingBanner({ b }: { b: BookingView }) {
  const { t } = useI18n();
  const badge = badgeOf(b);
  return (
    <div class={BADGE_CLASS[badge]} role="status" data-testid="bk-banner" data-badge={badge}>
      <strong>{badgeText(t, badge)}</strong>
      <p class="muted">{t('bk.simulated')}</p>
    </div>
  );
}

/** Localized venue label from the projection (party or public label, as the server chose). */
export function venueLabel(locale: string, x: { venue_label_zh: string; venue_label_en: string }) {
  return locale === 'en' ? x.venue_label_en : x.venue_label_zh;
}

/** A refusal the server answered definitively, as localized text (never raw server text). */
const ERR_KEYS: Record<string, MessageKey> = {
  stale_version: 'bk.err.stale',
  stale_revision: 'bk.err.stale',
  booking_unavailable: 'bk.err.unavailable',
  venue_not_agreed: 'bk.err.venueFirst',
  visit_window_ended: 'bk.err.windowEnded',
  visit_started: 'bk.err.visitStarted',
  consent_required: 'bk.err.consentRequired',
  schedule_conflict: 'bk.err.conflict',
  already_confirmed: 'bk.err.alreadyConfirmed',
  booking_cancelled: 'bk.err.cancelled',
  idempotency_key_reused: 'bk.err.keyReused',
  mock_payment_declined: 'bk.err.declined',
  recipient_not_eligible: 'bk.err.notEligible',
  requester_not_eligible: 'bk.err.notEligible',
  invalid_transition: 'bk.err.transition',
  booking_exists: 'bk.reason.booking_exists',
  booking_confirmed: 'bk.reason.booking_confirmed',
  recipient_declined: 'bk.reason.recipient_declined',
  reschedule_required: 'bk.reason.reschedule_required',
  reschedule_used: 'bk.reason.reschedule_used',
};
export function bookingError(t: T, status: number, data: unknown): string {
  const code = (typeof data === 'object' && data !== null ? (data as { error?: unknown }).error : undefined) as string | undefined;
  if (typeof code === 'string' && Object.hasOwn(ERR_KEYS, code)) return t(ERR_KEYS[code]!);
  if (status === 404) return t('bk.denied.body');
  if (status === 401) return t('orders.noPersona');
  return t('bk.err.generic');
}

/** One booking in 我的预约. */
export function BookingCard({ b }: { b: BookingView }) {
  const { t, locale } = useI18n();
  const text = useOrderText();
  const badge = badgeOf(b);
  return (
    <a class="list-item vi2d-booking-row" href={hrefFor('booking', b.booking_id)} data-testid="booking-card" data-booking={b.booking_id} data-badge={badge}>
      <span class="disc-cat-icon">
        <Icon name={categoryIcon(b.category)} size={20} />
      </span>
      <span class="vi2d-proposal-main">
        <strong>{codeLabel(t, 'category', b.category)}</strong>
        <small>
          {startText(b.start_local)} · {text.duration(b.duration_min)}
        </small>
        <small>{venueLabel(locale, b)}</small>
        <span class={PILL_CLASS[badge]}>{badgeText(t, badge)}</span>
        {/* M07 (Batch 4): the visit status from the server projection (confirmed bookings only). */}
        {hasM07(b) && b.status === 'confirmed' && <small data-testid="booking-card-visit">{t(visitStatusKey(b))}</small>}
      </span>
      <span class="vi2d-proposal-end">
        <span class="vi2d-proposal-amount">
          <small>{t('vi2d.bk.amountShort')}</small>
          <strong>{t('price.yuan', { yuan: yuan(b.amount_fen) })}</strong>
        </span>
        <span class="chevron">›</span>
      </span>
    </a>
  );
}

/** FC-B3-2: Option D explanations (never a permission; the server decides). */
const OPTION_D_TEXT = {
  after_first_decline: 'bk.optionD.afterFirstDecline',
  reschedule_required: 'bk.optionD.rescheduleRequired',
  reschedule_used: 'bk.optionD.rescheduleUsed',
  ended: 'bk.optionD.ended',
} as const;
export function OptionDNotice({ options }: { options: Pick<BookingOptions, 'reschedule_state' | 'unavailable_reason'> | null }) {
  const { t } = useI18n();
  const note = optionDNote(options);
  if (note === 'none') return null;
  return (
    <div class="notice" role="status" data-testid="bk-optiond" data-note={note}>
      <p>{t(OPTION_D_TEXT[note])}</p>
      {note !== 'ended' && <p class="muted">{t('bk.optionD.rules')}</p>}
    </div>
  );
}

/**
 * Requester-only F02 booking panel on the proposal screen (replaces the M05 placeholders).
 * Shows the server's booking summary and, only when the server's booking-options say so
 * (can_create), the Book action with server-listed venues. A companion never renders this.
 */
export function BookingPanel({ p }: { p: RequesterProposal & { booking?: BookingSummary } }) {
  const { t, locale } = useI18n();
  const [options, setOptions] = useState<BookingOptions | null>(null);
  const [optStatus, setOptStatus] = useState<number | null>(null);
  const [venue, setVenue] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [existingId, setExistingId] = useState<string | null>(null);
  const busy = useRef(false);
  const summary = p.booking ?? null;

  async function loadOptions() {
    const res = await api.get<BookingOptions>(`/api/proposals/${p.proposal_id}/booking-options`);
    setOptStatus(res.status);
    if (res.status === 200 && res.data && res.data.proposal_id === p.proposal_id) {
      setOptions(res.data);
      setVenue((v) => (res.data!.venues.some((x) => x.meeting_place_id === v) ? v : (res.data!.venues[0]?.meeting_place_id ?? '')));
    } else setOptions(null);
  }
  useEffect(() => {
    void loadOptions();
  }, [p.proposal_id, p.status, p.current_revision, summary?.id, summary?.status, summary?.sub_stage]);

  async function book() {
    if (busy.current || !options) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setUncertain(false);
    setExistingId(null);
    try {
      const res = await api.post<BookingView>(`/api/proposals/${p.proposal_id}/booking`, {
        expectedRevision: options.expected_revision,
        meetingPlaceId: venue,
      });
      if (res.status === 201 && isBookingView(res.data)) {
        location.hash = hrefFor('booking', res.data.booking_id);
        return;
      }
      setConfirming(false);
      if (isUncertain(res.status) || res.status === 201) setUncertain(true); // never retried automatically
      else {
        setError(bookingError(t, res.status, res.data));
        // existing_id is sent only to the authorized requester for its own live booking.
        const ex = (res.data as { existing_id?: unknown } | null)?.existing_id;
        setExistingId(typeof ex === 'string' ? ex : null);
      }
      await loadOptions();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const offer = canOfferBook(p.status, options);
  const reason = options ? effectiveReason(options) : null;
  return (
    <div class="card vi2d-bk-panel" data-testid="bk-panel">
      <h2>{t('bk.panel.title')}</h2>
      <p class="muted">{t('neg.notBooking')}</p>
      {summary && (
        <a class="list-item vi2d-summary" href={hrefFor('booking', summary.id)} data-testid="bk-summary" data-status={summary.status} data-badge={summaryBadge(summary)}>
          <span>
            <strong>{t('bk.panel.current')}</strong>
            <small>{badgeText(t, summaryBadge(summary))}</small>
          </span>
          <span class="chevron">›</span>
        </a>
      )}
      <OptionDNotice options={options} />
      {uncertain && (
        <div class="notice warn" role="status" data-testid="bk-create-uncertain">
          <p>{t('bk.uncertain.create')}</p>
          <a class="btn secondary" href="#/bookings">
            {t('bk.list.title')}
          </a>
        </div>
      )}
      {error && (
        <p class="error" role="alert" data-testid="bk-panel-error">
          {error}
        </p>
      )}
      {existingId && (
        <a class="btn secondary" href={hrefFor('booking', existingId)} data-testid="bk-existing-link">
          {t('bk.panel.current')}
        </a>
      )}
      {offer && options ? (
        <div data-testid="bk-book-form">
          <fieldset class="field">
            <legend>{t('bk.venue.choose')}</legend>
            {options.venues.map((v) => (
              <label key={v.meeting_place_id} class="radio">
                <input
                  type="radio"
                  name="bk-venue"
                  value={v.meeting_place_id}
                  checked={venue === v.meeting_place_id}
                  onChange={() => setVenue(v.meeting_place_id)}
                  data-testid="bk-venue-option"
                />
                <span>{locale === 'en' ? v.label_en : v.label_zh}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" class="btn vi2d-book" disabled={pending || venue === ''} onClick={() => (setError(null), setConfirming(true))} data-testid="bk-book">
            {t('bk.action.book')}
          </button>
        </div>
      ) : (
        p.status === 'agreed' &&
        options &&
        reason &&
        reason !== 'booking_exists' && (
          <p class="muted" data-testid="bk-unavailable" data-reason={reason}>
            {t(reason === 'other' ? 'bk.err.unavailable' : (`bk.reason.${reason}` as MessageKey))}
          </p>
        )
      )}
      {optStatus !== null && optStatus !== 200 && p.status === 'agreed' && (
        <p class="muted" data-testid="bk-options-error">
          {t(optStatus === 403 ? 'bk.err.notEligible' : 'bk.err.unavailable')}
        </p>
      )}
      {confirming && (
        <ActionConfirm
          title={t('bk.confirm.book.title')}
          confirmLabel={t('bk.action.book')}
          pending={pending}
          error={null}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void book()}
        >
          <p>{t('bk.confirm.book.body')}</p>
        </ActionConfirm>
      )}
    </div>
  );
}

/** Companion side of the proposal screen: no booking data, only a pointer to its own bookings. */
export function CompanionBookingsLink() {
  const { t } = useI18n();
  return (
    <div class="card" data-testid="bk-companion-link">
      <p class="muted">{t('neg.notBooking')}</p>
      <a class="btn secondary" href="#/bookings">
        {t('bk.list.title')}
      </a>
    </div>
  );
}
