// M05 Batch 3 (T5): shared display pieces for the negotiation screens (C04, C05 direct request,
// E03, negotiation detail, 我的协商). Everything shown comes from the server's approved
// projections (B3-IC3): a companion-side view has no field for a requester or elder identity, an
// order id or a description, so none can be rendered. Codes are translated here.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import {
  type ActionOutcome,
  type Banner,
  bannerOf,
  type CreateCriteria,
  type CreateOutcome,
  currentOf,
  DURATIONS,
  isUncertain,
  isUnreadableSuccess,
  type Party,
  parseYuan,
  PRICE_MAX_YUAN,
  PRICE_MIN_YUAN,
  type ProposalList,
  type ProposalView,
  reconcileCreate,
} from '../negotiation.ts';
import { hrefFor } from '../router.ts';
import { Icon } from '../components/Icon.tsx';
import { categoryIcon } from './discoverViews.tsx';
import { Fact, useOrderText } from './orderViews.tsx';

type T = ReturnType<typeof useI18n>['t'];
export const yuan = (fen: number) => Math.round(fen / 100);
export const startText = (s: string) => s.replace('T', ' ');

/** Banner classes: agreed is shown as positive but always labelled "not a booking". */
const BANNER_CLASS: Record<Banner, string> = {
  agreed: 'notice ok',
  reopened: 'notice',
  awaiting_me: 'notice',
  awaiting_other: 'notice muted-notice',
  blocked: 'notice warn',
  expired: 'notice warn',
  rejected: 'notice warn',
  withdrawn: 'notice warn',
  lapsed: 'notice warn',
};

/** Banner text: a reopened Path B proposal holds no order reservation, so it says so differently. */
export const bannerText = (t: T, p: ProposalView, b: Banner = bannerOf(p)) =>
  b === 'reopened' && p.origin === 'profile' ? t('neg.banner.reopenedProfile') : t(`neg.banner.${b}`);

export function StateBanner({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const b = bannerOf(p);
  return (
    <div class={BANNER_CLASS[b]} role="status" data-testid="neg-banner" data-banner={b}>
      <strong>{bannerText(t, p, b)}</strong>
      {b === 'lapsed' && p.close_reason && <p data-testid="neg-reason">{t(`neg.reason.${p.close_reason}` as 'neg.reason.expired')}</p>}
    </div>
  );
}

export const partyName = (t: T, me: Party, party: Party) => (party === me ? t('neg.you') : t(`neg.party.${party}`));

/** Status-pill classes for the server's banner in a list row (presentation only). */
const PILL_CLASS: Record<Banner, string> = {
  agreed: 'status-pill vi2d-pill ok',
  reopened: 'status-pill vi2d-pill',
  awaiting_me: 'status-pill vi2d-pill',
  awaiting_other: 'status-pill vi2d-pill quiet',
  blocked: 'status-pill vi2d-pill warn',
  expired: 'status-pill vi2d-pill warn',
  rejected: 'status-pill vi2d-pill warn',
  withdrawn: 'status-pill vi2d-pill warn',
  lapsed: 'status-pill vi2d-pill warn',
};

/**
 * VI-2D: the label of the current revision's amount. "Agreed" only when the server's status is
 * agreed; otherwise it is the latest proposed amount. Never a booking or a payment.
 */
export const amountLabel = (t: T, p: Pick<ProposalView, 'status'>) => t(p.status === 'agreed' ? 'vi2d.amount.agreed' : 'vi2d.amount.latest');

/** Current terms card, shared by both sides (VI-2D, 007I/007J: activity, amount, then the facts). */
export function TermsCard({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const text = useOrderText();
  const cur = currentOf(p);
  return (
    <div class="card vi2d-terms" data-testid="neg-terms">
      <p class="sim-badge">{t('neg.sim')}</p>
      <div class="vi2d-head">
        <span class="disc-cat-icon large">
          <Icon name={categoryIcon(p.category)} size={32} />
        </span>
        <div class="vi2d-head-text">
          <h2>
            {t('neg.terms.title')} · <span data-testid="neg-revision">{t('neg.terms.revision', { n: p.current_revision })}</span>
          </h2>
          <p class="vi2d-head-sub">{codeLabel(t, 'category', p.category)}</p>
        </div>
      </div>
      {cur && (
        <div class="vi2d-amount">
          <span class="vi2d-amount-label">{amountLabel(t, p)}</span>
          <strong class="price-figure" data-testid="neg-price">
            {t('price.yuan', { yuan: yuan(cur.price_fen) })}
          </strong>
          <small class="muted" data-testid="neg-reference">
            {p.reference_price_kind === 'requester_proposed'
              ? t('neg.ref.requester', { price: yuan(p.reference_price_fen) })
              : t('neg.ref.companion', { price: yuan(p.reference_price_fen) })}
          </small>
        </div>
      )}
      <div class="vi2d-facts">
        {cur && (
          <>
            <Fact icon="calendar" label={t('neg.terms.start')} valueTestId="neg-start">
              {startText(cur.start_local)}
            </Fact>
            <Fact icon="clock" label={t('order.duration')} valueTestId="neg-duration">
              {text.duration(cur.duration_min)}
            </Fact>
          </>
        )}
        <Fact icon="map" label={t('order.area')}>
          {text.area(p)}
        </Fact>
        <Fact icon="pin" label={t('order.place')}>
          {text.place(p.place_type)}
        </Fact>
      </div>
      {!cur && (
        <p class="muted" data-testid="neg-reference">
          {p.reference_price_kind === 'requester_proposed'
            ? t('neg.ref.requester', { price: yuan(p.reference_price_fen) })
            : t('neg.ref.companion', { price: yuan(p.reference_price_fen) })}
        </p>
      )}
      {p.my_party === 'requester' ? (
        <div class="vi2d-parties">
          <p data-testid="neg-counterpart">{t('neg.counterpart', { alias: p.companion.display_name })}</p>
          <p class="muted">{t('neg.recipient', { name: p.recipient.display_name })}</p>
        </div>
      ) : (
        <p class="notice-inline" data-testid="neg-companion-privacy">
          {t('neg.companionSide')}
        </p>
      )}
    </div>
  );
}

/** Revision timeline: who proposed what, who accepted it; older acceptances are superseded. */
export function Timeline({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const text = useOrderText();
  return (
    <div class="card vi2d-timeline" data-testid="neg-timeline">
      <h2>{t('neg.timeline.title')}</h2>
      {[...p.revisions].reverse().map((r) => {
        const superseded = r.revision_no < p.current_revision;
        return (
          <div class="timeline-item" key={r.revision_no} data-testid="neg-rev" data-rev={r.revision_no} data-superseded={String(superseded)}>
            <strong>{t('neg.terms.revision', { n: r.revision_no })}</strong>
            <small>{t('neg.timeline.by', { party: partyName(t, p.my_party, r.proposed_by) })}</small>
            <small>
              {startText(r.start_local)} · {text.duration(r.duration_min)} · {t('price.yuan', { yuan: yuan(r.price_fen) })}
            </small>
            <small data-testid="neg-rev-accepted">
              {r.accepted_by.length === 0
                ? t('neg.timeline.none')
                : t('neg.timeline.acceptedBy', { parties: r.accepted_by.map((x) => partyName(t, p.my_party, x)).join(' / ') })}
            </small>
            {superseded && r.accepted_by.length > 0 && (
              <small class="muted" data-testid="neg-rev-superseded">
                {t('neg.timeline.superseded')}
              </small>
            )}
          </div>
        );
      })}
    </div>
  );
}

// M06 Batch 3: the former disabled M06 placeholders (M06Steps) are replaced by the requester-only
// BookingPanel and the companion's CompanionBookingsLink in bookingViews.tsx (M06_PLAN.md §10).

/** One proposal in 我的协商 / E03 (VI-2D: activity icon, terms, the labelled amount and the server's state). */
export function ProposalCard({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const text = useOrderText();
  const cur = currentOf(p);
  const b = bannerOf(p);
  return (
    <a class="list-item vi2d-proposal" href={hrefFor('proposal', p.proposal_id)} data-testid="proposal-card" data-proposal={p.proposal_id} data-banner={b}>
      <span class="disc-cat-icon">
        <Icon name={categoryIcon(p.category)} size={20} />
      </span>
      <span class="vi2d-proposal-main">
        <strong>
          {codeLabel(t, 'category', p.category)} · {t(`neg.list.origin.${p.origin}`)}
        </strong>
        {p.my_party === 'requester' && <small>{t('neg.counterpart', { alias: p.companion.display_name })}</small>}
        {cur && (
          <small>
            {startText(cur.start_local)} · {text.duration(cur.duration_min)}
          </small>
        )}
        <span class={PILL_CLASS[b]}>{bannerText(t, p, b)}</span>
      </span>
      <span class="vi2d-proposal-end">
        {cur && (
          <span class="vi2d-proposal-amount">
            <small>{amountLabel(t, p)}</small>
            <strong>{t('price.yuan', { yuan: yuan(cur.price_fen) })}</strong>
          </span>
        )}
        <span class="chevron">›</span>
      </span>
    </a>
  );
}

const FIELD_KEYS = {
  startLocal: 'neg.form.time',
  durationMin: 'neg.form.duration',
  priceFen: 'neg.form.price',
  recipientId: 'neg.form.servedPerson',
  category: 'neg.form.category',
  placeType: 'neg.form.place',
  areaCode: 'neg.form.area',
} as const;

/** A refusal the server answered definitively, as localized text (never raw server text). */
export function negError(t: T, status: number, data: unknown): string {
  const body = (typeof data === 'object' && data !== null ? data : {}) as { error?: unknown; field?: unknown; existing_id?: unknown };
  switch (body.error) {
    case 'duplicate_proposal':
      // Without an own existing_id the refusal says nothing about anyone else's negotiation (B3-IC2).
      return t(typeof body.existing_id === 'string' ? 'neg.err.duplicate' : 'neg.err.unavailable');
    case 'proposal_unavailable':
      return t('neg.err.unavailable');
    case 'stale_revision':
      return t('neg.err.stale');
    case 'invalid_transition':
      return t('neg.err.transition');
    case 'revision_limit':
      return t('neg.err.limit');
    case 'companion_profile_required':
      return t('neg.err.profileRequired');
    case 'companion_not_eligible':
    case 'requester_not_eligible':
      return t('neg.err.notEligible');
    case 'schedule_out_of_range':
      return t('neg.err.schedule');
    case 'invalid_field': {
      const f = typeof body.field === 'string' && Object.hasOwn(FIELD_KEYS, body.field) ? FIELD_KEYS[body.field as keyof typeof FIELD_KEYS] : null;
      return f ? t('neg.err.invalid', { field: t(f) }) : t('neg.err.generic');
    }
  }
  if (status === 404) return t('neg.err.notFound');
  if (status === 401) return t('orders.noPersona');
  return t('neg.err.generic');
}

export type UncertainState = 'checking' | ActionOutcome['kind'] | CreateOutcome['kind'];
const NOTICE_TEXT = {
  checking: 'neg.uncertain.checking',
  reflected: 'neg.uncertain.reflected',
  not_applied: 'neg.uncertain.notApplied',
  found: 'neg.uncertain.found',
  not_found: 'neg.uncertain.notFound',
  inconclusive: 'neg.uncertain.inconclusive',
  lost_access: 'neg.denied.body',
} as const;

/**
 * B3-IC1: the outcome of an uncertain write in neutral words. No state claims which request
 * produced it; "found" only offers the matching negotiation, "inconclusive" offers a manual
 * refresh and 我的协商, and nothing is retried.
 */
export function UncertainNotice({ state, foundId, onRefresh }: { state: UncertainState; foundId?: string | null; onRefresh: () => void }) {
  const { t } = useI18n();
  const cls = state === 'inconclusive' || state === 'checking' || state === 'lost_access' ? 'notice warn' : 'notice';
  return (
    <div class={cls} role="status" data-testid="neg-uncertain" data-state={state}>
      <p>{t(NOTICE_TEXT[state])}</p>
      {(state === 'inconclusive' || state === 'found') && (
        <div class="btn-row">
          {state === 'found' && foundId && (
            <a class="btn" href={hrefFor('proposal', foundId)} data-testid="neg-uncertain-open">
              {t('neg.uncertain.open')}
            </a>
          )}
          {state === 'inconclusive' && (
            <button type="button" class="btn secondary" onClick={onRefresh} data-testid="neg-uncertain-refresh">
              {t('neg.uncertain.refresh')}
            </button>
          )}
          <a class="btn secondary" href="#/negotiations" data-testid="neg-uncertain-list">
            {t('neg.uncertain.toList')}
          </a>
        </div>
      )}
    </div>
  );
}

/** Duration select and whole-yuan price input, shared by C04, C05 and counter forms. */
export function DurationPrice({
  duration,
  priceText,
  onDuration,
  onPrice,
}: {
  duration: number;
  priceText: string;
  onDuration: (d: number) => void;
  onPrice: (text: string) => void;
}) {
  const { t } = useI18n();
  const text = useOrderText();
  return (
    <>
      <label class="field">
        <span>{t('neg.form.duration')}</span>
        <select value={String(duration)} onChange={(e) => onDuration(Number(e.currentTarget.value))} data-testid="neg-form-duration">
          {DURATIONS.map((d) => (
            <option key={d} value={String(d)}>
              {text.duration(d)}
            </option>
          ))}
        </select>
      </label>
      <label class="field">
        <span>{t('neg.form.price')}</span>
        <input
          type="number"
          inputMode="numeric"
          min={PRICE_MIN_YUAN}
          max={PRICE_MAX_YUAN}
          step={1}
          value={priceText}
          onInput={(e) => onPrice(e.currentTarget.value)}
          aria-invalid={parseYuan(priceText) === null}
          data-testid="neg-form-price"
        />
        {parseYuan(priceText) === null ? (
          <small class="error" data-testid="neg-form-price-error">
            {t('neg.form.priceInvalid', { min: PRICE_MIN_YUAN, max: PRICE_MAX_YUAN })}
          </small>
        ) : (
          <small class="muted">{t('neg.form.priceHint', { min: PRICE_MIN_YUAN, max: PRICE_MAX_YUAN })}</small>
        )}
      </label>
    </>
  );
}

/** Wraps a terms form with the "submitting means you accept this revision" note and actions. */
export function TermsFormShell({
  title,
  children,
  pending,
  canSubmit,
  error,
  onSubmit,
  onCancel,
  testId,
}: {
  title: string;
  children: ComponentChildren;
  pending: boolean;
  canSubmit: boolean;
  error: string | null;
  onSubmit: () => void;
  onCancel?: () => void;
  testId: string;
}) {
  const { t } = useI18n();
  return (
    <div class="card vi2d-terms-form" data-testid={testId}>
      <h2>{title}</h2>
      {children}
      <p class="notice-inline vi2d-commit-note" data-testid={`${testId}-note`}>
        <Icon name="check" size={20} />
        <span>{t('neg.form.submitNote')}</span>
      </p>
      {error && (
        <p class="error" role="alert" data-testid={`${testId}-error`}>
          {error}
        </p>
      )}
      <div class="btn-col">
        <button
          type="button"
          class={pending ? 'btn is-pending' : 'btn'}
          aria-busy={pending}
          disabled={pending || !canSubmit}
          onClick={onSubmit}
          data-testid={`${testId}-submit`}
        >
          {pending && <span class="spinner" aria-hidden="true" />}
          <span>{pending ? t('confirm.pending') : t('neg.form.submit')}</span>
        </button>
        {onCancel && (
          <button type="button" class="btn secondary" disabled={pending} onClick={onCancel} data-testid={`${testId}-cancel`}>
            {t('neg.form.cancel')}
          </button>
        )}
      </div>
    </div>
  );
}

// ---- B3-IC1: guarded creation (C04, C05) --------------------------------------------------------

/**
 * A create flow that never retries and never guesses. A 201 or an own duplicate opens the
 * proposal. Just before submitting, the caller's own proposal ids are recorded; an uncertain answer
 * (no response, timeout, 5xx, or a 2xx without the expected body) keeps the form locked and
 * reconciles from the caller's own proposals against that snapshot. "found" offers the matching
 * negotiation without claiming which request created it and keeps the form locked; only
 * "not_found" re-enables it; "inconclusive" stays locked with a manual refresh.
 */
export function useCreateFlow(path: string, criteria: () => CreateCriteria | null) {
  const { t } = useI18n();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState<UncertainState | null>(null);
  const [foundId, setFoundId] = useState<string | null>(null);
  const checking = useRef(false);
  const last = useRef<{ criteria: CreateCriteria; beforeIds: ReadonlySet<string> | null } | null>(null);

  const reconcile = async () => {
    const l = last.current;
    if (!l || checking.current) return;
    checking.current = true;
    setUncertain('checking');
    try {
      const res = await api.get<ProposalList>('/api/proposals');
      const r = reconcileCreate(l.criteria, res.status, res.data, l.beforeIds);
      setFoundId(r.kind === 'found' ? r.proposalId : null);
      setUncertain(r.kind);
    } finally {
      checking.current = false;
    }
  };

  const locked = pending || uncertain === 'checking' || uncertain === 'inconclusive' || uncertain === 'found' || uncertain === 'lost_access';

  const submit = async (body: Record<string, unknown>) => {
    const c = criteria();
    if (busy.current || checking.current || !c || locked) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setUncertain(null);
    setFoundId(null);
    try {
      // Snapshot of the caller's own proposals: a closed match that already existed is never evidence.
      const snap = await api.get<ProposalList>('/api/proposals');
      const beforeIds = snap.status === 200 && snap.data && Array.isArray(snap.data.items) ? new Set(snap.data.items.map((p) => p.proposal_id)) : null;
      last.current = { criteria: c, beforeIds };
      const res = await api.post<{ proposal_id?: string; existing_id?: string; error?: string }>(path, body);
      const created = res.status === 201 && typeof res.data?.proposal_id === 'string';
      if (created) {
        location.hash = hrefFor('proposal', res.data!.proposal_id!);
      } else if (res.status === 409 && res.data?.error === 'duplicate_proposal' && typeof res.data.existing_id === 'string') {
        location.hash = hrefFor('proposal', res.data.existing_id); // own existing proposal only (B2-IC2)
      } else if (isUncertain(res.status) || isUnreadableSuccess(res.status, created)) {
        await reconcile();
      } else {
        setError(negError(t, res.status, res.data));
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return { submit, pending, error, uncertain, foundId, reconcile, locked };
}
