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
  type Banner,
  bannerOf,
  clampYuan,
  currentOf,
  DURATIONS,
  type Party,
  PRICE_MAX_YUAN,
  PRICE_MIN_YUAN,
  type CreateCriteria,
  isUncertain,
  type ProposalList,
  type ProposalView,
  type Reconciled,
  reconcileCreate,
} from '../negotiation.ts';
import { hrefFor } from '../router.ts';
import { DisabledFutureAction } from './discoverViews.tsx';
import { useOrderText } from './orderViews.tsx';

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

export function StateBanner({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const b = bannerOf(p);
  return (
    <div class={BANNER_CLASS[b]} role="status" data-testid="neg-banner" data-banner={b}>
      <strong>{t(`neg.banner.${b}`)}</strong>
      {b === 'lapsed' && p.close_reason && <p data-testid="neg-reason">{t(`neg.reason.${p.close_reason}` as 'neg.reason.expired')}</p>}
    </div>
  );
}

export const partyName = (t: T, me: Party, party: Party) => (party === me ? t('neg.you') : t(`neg.party.${party}`));

/** Current terms card, shared by both sides. */
export function TermsCard({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const text = useOrderText();
  const cur = currentOf(p);
  return (
    <div class="card" data-testid="neg-terms">
      <p class="sim-badge">{t('neg.sim')}</p>
      <h2>
        {t('neg.terms.title')} · <span data-testid="neg-revision">{t('neg.terms.revision', { n: p.current_revision })}</span>
      </h2>
      <div class="row">
        <span>{t('order.category')}</span>
        <strong>{codeLabel(t, 'category', p.category)}</strong>
      </div>
      <div class="row">
        <span>{t('order.area')}</span>
        <strong>{text.area(p)}</strong>
      </div>
      <div class="row">
        <span>{t('order.place')}</span>
        <strong>{text.place(p.place_type)}</strong>
      </div>
      {cur && (
        <>
          <div class="row">
            <span>{t('neg.terms.start')}</span>
            <strong data-testid="neg-start">{startText(cur.start_local)}</strong>
          </div>
          <div class="row">
            <span>{t('order.duration')}</span>
            <strong data-testid="neg-duration">{text.duration(cur.duration_min)}</strong>
          </div>
          <div class="row">
            <span>{t('order.price')}</span>
            <strong data-testid="neg-price">{t('price.yuan', { yuan: yuan(cur.price_fen) })}</strong>
          </div>
        </>
      )}
      <p class="muted" data-testid="neg-reference">
        {p.reference_price_kind === 'requester_proposed'
          ? t('neg.ref.requester', { price: yuan(p.reference_price_fen) })
          : t('neg.ref.companion', { price: yuan(p.reference_price_fen) })}
      </p>
      {p.my_party === 'requester' ? (
        <>
          <p data-testid="neg-counterpart">{t('neg.counterpart', { alias: p.companion.display_name })}</p>
          <p class="muted">{t('neg.recipient', { name: p.recipient.display_name })}</p>
        </>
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
    <div class="card" data-testid="neg-timeline">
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

/** B3-IC4: the M06 steps, always visible and genuinely disabled. */
export function M06Steps() {
  const { t } = useI18n();
  return (
    <div class="card" data-testid="neg-m06">
      <h2>{t('neg.m06.title')}</h2>
      <p class="muted">{t('neg.notBooking')}</p>
      <DisabledFutureAction label={t('neg.m06.consent')} note={t('neg.m06.note')} testId="m06-consent" />
      <DisabledFutureAction label={t('neg.m06.payment')} note={t('neg.m06.note')} testId="m06-payment" />
      <DisabledFutureAction label={t('neg.m06.confirm')} note={t('neg.m06.note')} testId="m06-confirm" />
      <DisabledFutureAction label={t('neg.m06.meetingPlace')} note={t('neg.m06.note')} testId="m06-address" />
    </div>
  );
}

/** One proposal in 我的协商 / E03. */
export function ProposalCard({ p }: { p: ProposalView }) {
  const { t } = useI18n();
  const text = useOrderText();
  const cur = currentOf(p);
  const b = bannerOf(p);
  return (
    <a class="list-item" href={hrefFor('proposal', p.proposal_id)} data-testid="proposal-card" data-proposal={p.proposal_id} data-banner={b}>
      <span>
        <strong>
          {codeLabel(t, 'category', p.category)} · {t(`neg.list.origin.${p.origin}`)}
        </strong>
        {p.my_party === 'requester' && <small>{t('neg.counterpart', { alias: p.companion.display_name })}</small>}
        {cur && (
          <small>
            {startText(cur.start_local)} · {text.duration(cur.duration_min)} · {t('price.yuan', { yuan: yuan(cur.price_fen) })}
          </small>
        )}
        <small>{t(`neg.banner.${b}`)}</small>
      </span>
      <span class="chevron">›</span>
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
      return t(typeof body.existing_id === 'string' ? 'neg.err.duplicate' : 'neg.err.duplicateOther');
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

/** B3-IC1: the outcome of an uncertain write, with a neutral text while it cannot be confirmed. */
export function UncertainNotice({ state, onRefresh }: { state: 'checking' | Reconciled['kind']; onRefresh: () => void }) {
  const { t } = useI18n();
  if (state === 'confirmed') return <p class="notice ok" role="status" data-testid="neg-uncertain" data-state={state}>{t('neg.uncertain.confirmed')}</p>;
  if (state === 'not_applied') return <p class="notice" role="status" data-testid="neg-uncertain" data-state={state}>{t('neg.uncertain.notApplied')}</p>;
  if (state === 'lost_access') return <p class="notice warn" role="status" data-testid="neg-uncertain" data-state={state}>{t('neg.denied.body')}</p>;
  return (
    <div class="notice warn" role="status" data-testid="neg-uncertain" data-state={state}>
      <p>{t(state === 'checking' ? 'neg.uncertain.checking' : 'neg.uncertain.inconclusive')}</p>
      {state === 'inconclusive' && (
        <div class="btn-row">
          <button type="button" class="btn secondary" onClick={onRefresh} data-testid="neg-uncertain-refresh">
            {t('neg.uncertain.refresh')}
          </button>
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
  priceYuan,
  onDuration,
  onPrice,
}: {
  duration: number;
  priceYuan: number;
  onDuration: (d: number) => void;
  onPrice: (y: number) => void;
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
          value={String(priceYuan)}
          onInput={(e) => onPrice(clampYuan(Number(e.currentTarget.value)))}
          data-testid="neg-form-price"
        />
        <small class="muted">{t('neg.form.priceHint', { min: PRICE_MIN_YUAN, max: PRICE_MAX_YUAN })}</small>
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
    <div class="card" data-testid={testId}>
      <h2>{title}</h2>
      {children}
      <p class="notice-inline" data-testid={`${testId}-note`}>
        {t('neg.form.submitNote')}
      </p>
      {error && (
        <p class="error" role="alert" data-testid={`${testId}-error`}>
          {error}
        </p>
      )}
      <div class="btn-col">
        <button type="button" class="btn" disabled={pending || !canSubmit} onClick={onSubmit} data-testid={`${testId}-submit`}>
          {pending ? t('confirm.pending') : t('neg.form.submit')}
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
 * A create flow that never retries and never guesses: a 201 or an own duplicate opens the
 * proposal; an uncertain answer (no response, timeout, 5xx) blocks further submission and
 * reconciles from the caller's own proposals; only a confirmed or not_applied result re-enables.
 */
export function useCreateFlow(path: string, criteria: () => CreateCriteria | null) {
  const { t } = useI18n();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState<'checking' | Reconciled['kind'] | null>(null);
  const lastCriteria = useRef<CreateCriteria | null>(null);

  const reconcile = async () => {
    const c = lastCriteria.current;
    if (!c) return;
    setUncertain('checking');
    const res = await api.get<ProposalList>('/api/proposals');
    const r = reconcileCreate(c, res.status, res.data);
    setUncertain(r.kind);
    if (r.kind === 'confirmed') location.hash = hrefFor('proposal', r.proposalId);
  };

  const submit = async (body: Record<string, unknown>) => {
    const c = criteria();
    if (busy.current || !c || uncertain === 'checking' || uncertain === 'inconclusive') return;
    busy.current = true;
    setPending(true);
    setError(null);
    lastCriteria.current = c;
    try {
      const res = await api.post<{ proposal_id?: string; existing_id?: string; error?: string }>(path, body);
      if (res.status === 201 && typeof res.data?.proposal_id === 'string') {
        location.hash = hrefFor('proposal', res.data.proposal_id);
      } else if (res.status === 409 && res.data?.error === 'duplicate_proposal' && typeof res.data.existing_id === 'string') {
        location.hash = hrefFor('proposal', res.data.existing_id); // own existing proposal only (B2-IC2)
      } else if (isUncertain(res.status)) {
        await reconcile();
      } else {
        setError(negError(t, res.status, res.data));
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const locked = pending || uncertain === 'checking' || uncertain === 'inconclusive';
  return { submit, pending, error, uncertain, reconcile, locked };
}
