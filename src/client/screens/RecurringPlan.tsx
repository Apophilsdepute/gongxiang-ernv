// M10 Batch 3 (PR-004/021; M10_PLAN.md §C.2, §Q.2; D-M10-B2-1): 定期陪伴 (#/plans, #/plan/<id>).
// - A plan is a schedule only. Every instance is an ordinary M05 proposal that the companion accepts or declines,
//   and an ordinary M06 booking that is confirmed and paid on its own; nothing here consents or pays.
// - Plans start from a past booking ("Make recurring" on the booking screen hands over a single-use, identity-bound
//   prefill). The owner offers the next instance, skips it or ends the plan; when the next instance cannot be
//   offered yet, the server's reason is shown (D-M10-B2-1), never guessed.
// - Reads are the owner's live-authorized projection (404 otherwise); writes are generation and viewer bound.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ProfileView } from '../discover.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeKey, errOf, isId, m10ErrorKey, newClientId, type Plan, type RebookPrefill, type ReviewView, setPlanPrefill, takePlanPrefill, useM10, useShownVersion, write } from '../m10.ts';
import { codeLabel } from '../messages.ts';
import { parseYuan, profileStartTimes } from '../negotiation.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { Loading } from './Community.tsx';

const weekdayKey = (d: number) => `m10.wd.${d}` as MessageKey;
/**
 * A representative calendar date for a weekday (0 = Sunday), used only to list the start times the companion's
 * profile offers on that kind of day (weekday or weekend bands). The plan's real dates come from the server: the
 * first offer is for the next such day after today (`next.slot_date` on the plan page).
 */
const sampleDateFor = (weekday: number) => `2030-01-${String(6 + weekday).padStart(2, '0')}`; // 2030-01-06 is a Sunday
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;

function CreatePlan({ prefill, onCreated, onCancel }: { prefill: RebookPrefill; onCreated: (id: string) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const profile = useLive<ProfileView>(`/api/companions/${prefill.profile_id}`);
  const [weekday, setWeekday] = useState('');
  const [time, setTime] = useState('');
  const [count, setCount] = useState(4);
  const [endDate, setEndDate] = useState('');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const clientId = useRef(newClientId());
  const times = profile.status === 200 && profile.data && weekday !== '' ? profileStartTimes(profile.data, sampleDateFor(Number(weekday)), prefill.duration_min) : [];
  const ok = weekday !== '' && times.includes(time);
  async function create() {
    if (!ok || pending) return;
    setPending(true);
    setMsg(null);
    const body: Record<string, unknown> = {
      client_id: clientId.current,
      recipient_id: prefill.recipient_id,
      profile_id: prefill.profile_id,
      category: prefill.category,
      weekday: Number(weekday),
      start_hm: time,
      duration_min: prefill.duration_min,
      place_type: prefill.place_type,
      max_instances: count,
    };
    if (endDate) body.end_date = endDate;
    const r = await write<{ plan_id: string }>('POST', '/api/recurring-plans', body);
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    const id = (r.data as { plan_id?: unknown } | null)?.plan_id;
    if ((r.status === 201 || r.status === 200) && isId('rp', id)) return onCreated(id);
    setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
  }
  return (
    <div class="card" data-testid="plan-create">
      <h2>{t('m10.plan.createTitle')}</h2>
      <p class="muted">{t('m10.plan.createHint')}</p>
      <p>
        {codeLabel(t, 'category', prefill.category)} · {codeLabel(t, 'place', prefill.place_type)} · {t('m10.plan.minutes', { n: prefill.duration_min })}
      </p>
      <label class="field">
        <span>{t('m10.plan.weekday')}</span>
        <select value={weekday} onChange={(e) => (setWeekday(e.currentTarget.value), setTime(''))} data-testid="plan-weekday">
          <option value="">{t('neg.form.choose')}</option>
          {WEEKDAYS.map((d) => (
            <option key={d} value={String(d)}>
              {t('m10.plan.every', { day: t(weekdayKey(d)) })}
            </option>
          ))}
        </select>
        <small class="muted">{t('m10.plan.weekdayHint')}</small>
      </label>
      <label class="field">
        <span>{t('m10.plan.time')}</span>
        <select value={time} onChange={(e) => setTime(e.currentTarget.value)} data-testid="plan-time">
          <option value="">{t('neg.form.choose')}</option>
          {times.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        {weekday !== '' && times.length === 0 && <small class="muted">{t('neg.form.noTimes')}</small>}
      </label>
      <label class="field">
        <span>{t('m10.plan.count')}</span>
        <select value={String(count)} onChange={(e) => setCount(Number(e.currentTarget.value))} data-testid="plan-count">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={String(n)}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label class="field">
        <span>{t('m10.plan.endDate')}</span>
        <input type="date" value={endDate} onInput={(e) => setEndDate(e.currentTarget.value)} data-testid="plan-end-date" />
      </label>
      <p class="muted">{t('m10.plan.consentNote')}</p>
      {msg && (
        <p class="error" role="alert" data-testid="plan-error">
          {msg}
        </p>
      )}
      <div class="btn-row">
        <button type="button" class="btn secondary" onClick={onCancel} disabled={pending}>
          {t('confirm.cancel')}
        </button>
        <button type="button" class="btn" disabled={!ok || pending} data-testid="plan-create-submit" onClick={() => void create()}>
          {pending ? t('confirm.pending') : t('m10.plan.create')}
        </button>
      </div>
    </div>
  );
}

export function Plans(_: ScreenProps) {
  const { t } = useI18n();
  const [prefill, setPrefill] = useState<RebookPrefill | null>(() => takePlanPrefill());
  const live = useM10<{ viewer: string; plans: Plan[] }>('/api/recurring-plans');
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  return (
    <>
      {prefill && (
        <CreatePlan
          prefill={prefill}
          onCreated={(id) => {
            setPrefill(null);
            location.hash = `#/plan/${id}`;
          }}
          onCancel={() => setPrefill(null)}
        />
      )}
      <div class="card" data-testid="plan-list">
        <h2>{t('m10.plan.listTitle')}</h2>
        {live.data.plans.length === 0 && (
          <p class="muted" data-testid="plan-empty">
            {t('m10.plan.empty')}
          </p>
        )}
        {live.data.plans.map((p) => (
          <a class="list-item" key={p.id} href={hrefFor('plan', p.id)} data-testid="plan-item" data-id={p.id} data-status={p.status}>
            <span>
              <strong>
                {t('m10.plan.every', { day: t(weekdayKey(p.weekday)) })} {p.start_hm}
              </strong>
              <small>
                {codeLabel(t, 'category', p.category)} · {t(p.status === 'active' ? 'm10.plan.active' : 'm10.plan.ended')}
              </small>
            </span>
            <span class="chevron">›</span>
          </a>
        ))}
      </div>
    </>
  );
}

function OfferNext({ plan, version, onDone }: { plan: Plan; version: number; onDone: (msg: string, proposalId?: string) => void }) {
  const { t } = useI18n();
  const profile = useLive<ProfileView>(`/api/companions/${plan.profile_id}`);
  const [area, setArea] = useState('');
  const [price, setPrice] = useState('');
  const [pending, setPending] = useState(false);
  const clientId = useRef(newClientId());
  const areas = profile.status === 200 && profile.data ? profile.data.service_areas : [];
  useEffect(() => {
    if (!area && areas.length > 0) setArea(areas[0]!);
  }, [areas.join(',')]);
  const yuan = price.trim() === '' ? null : parseYuan(price);
  const priceOk = price.trim() === '' || yuan !== null;
  async function offer() {
    if (pending || !area || !priceOk) return;
    setPending(true);
    const body: Record<string, unknown> = { client_id: clientId.current, expected_version: version, area_code: area };
    if (yuan !== null) body.price_fen = yuan * 100;
    const r = await write<{ proposal_id: string }>('POST', `/api/recurring-plans/${plan.id}/offer-next`, body);
    setPending(false);
    if (r.kind === 'unavailable') return onDone(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    const pid = (r.data as { proposal_id?: unknown } | null)?.proposal_id;
    if ((r.status === 200 || r.status === 201) && isId('ng', pid)) {
      clientId.current = newClientId();
      return onDone(t('m10.plan.offered'), pid);
    }
    const e = errOf(r.data);
    onDone(e.code === 'offer_not_yet_available' && typeof e.reason === 'string' ? t(codeKey('next', e.reason)) : t(m10ErrorKey(r.status, e.code, e.field)));
  }
  if (profile.status !== null && profile.status !== 200)
    return (
      <p class="muted" data-testid="plan-profile-unavailable">
        {t('m10.plan.profileUnavailable')}
      </p>
    );
  return (
    <div data-testid="plan-offer">
      <label class="field">
        <span>{t('neg.form.area')}</span>
        <select value={area} onChange={(e) => setArea(e.currentTarget.value)} data-testid="plan-area">
          {areas.map((a) => (
            <option key={a} value={a}>
              {codeLabel(t, 'area', a)}
            </option>
          ))}
        </select>
      </label>
      <label class="field">
        <span>{t('m10.plan.price')}</span>
        <input inputMode="numeric" value={price} placeholder={t('m10.plan.priceDefault')} onInput={(e) => setPrice(e.currentTarget.value)} data-testid="plan-price" />
      </label>
      <button type="button" class="btn" disabled={pending || !area || !priceOk} data-testid="plan-offer-next" onClick={() => void offer()}>
        {pending ? t('confirm.pending') : t('m10.plan.offerNext')}
      </button>
    </div>
  );
}

export function PlanDetail({ planId }: ScreenProps & { planId: string }) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; plan: Plan }>(isId('rp', planId) ? `/api/recurring-plans/${planId}` : null);
  const [msg, setMsg] = useState<string | null>(null);
  const [offered, setOffered] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [pending, setPending] = useState(false);
  const skipId = useRef(newClientId());
  // The version the owner was shown: a change in between (another tab, the companion leaving, the sweep) is refused
  // as stale and the refreshed plan is shown before the next action.
  const shown = useShownVersion(live.data, live.data?.plan.version ?? null);
  if (!isId('rp', planId)) return <Loading status={404} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const p = live.data.plan;
  const version = shown.version ?? p.version;
  const refresh = () => {
    shown.refresh();
    live.reload();
  };
  async function simple(kind: 'skip' | 'end') {
    if (pending) return;
    setPending(true);
    setMsg(null);
    const body: Record<string, unknown> = kind === 'skip' ? { client_id: skipId.current, expected_version: version } : { expected_version: version };
    const r = await write('POST', `/api/recurring-plans/${p.id}/${kind}`, body);
    setPending(false);
    setConfirmEnd(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200 || r.status === 201) {
      if (kind === 'skip') skipId.current = newClientId();
      setMsg(t(kind === 'skip' ? 'm10.plan.skipped' : 'm10.plan.endedDone'));
    } else {
      const e = errOf(r.data);
      setMsg(e.code === 'offer_not_yet_available' && typeof e.reason === 'string' ? t(codeKey('next', e.reason)) : t(m10ErrorKey(r.status, e.code, e.field)));
    }
    refresh();
  }
  return (
    <>
      <div class="card" data-testid="plan-detail" data-id={p.id} data-status={p.status} data-version={p.version}>
        <h2>
          {t('m10.plan.every', { day: t(weekdayKey(p.weekday)) })} {p.start_hm}
        </h2>
        <p>
          {codeLabel(t, 'category', p.category)} · {codeLabel(t, 'place', p.place_type)} · {t('m10.plan.minutes', { n: p.duration_min })}
        </p>
        <p class="muted">
          {t('m10.plan.limit', { n: p.max_instances })}
          {p.end_date ? ` · ${t('m10.plan.until', { date: p.end_date })}` : ''}
        </p>
        <p data-testid="plan-status">
          <span class={p.status === 'active' ? 'badge ok' : 'badge warn'}>{t(p.status === 'active' ? 'm10.plan.active' : 'm10.plan.ended')}</span>
          {p.ended_reason && <small class="muted"> {t(codeKey('planEnd', p.ended_reason))}</small>}
        </p>
        <p class="muted">{t('m10.plan.consentNote')}</p>
      </div>
      <div class="card" data-testid="plan-instances">
        <h2>{t('m10.plan.instances')}</h2>
        {p.instances.length === 0 && <p class="muted">{t('m10.plan.noInstances')}</p>}
        {p.instances.map((i) => (
          <div class="list-item" key={i.id} data-testid="plan-instance" data-state={i.state} data-seq={i.seq}>
            <span>
              <strong>
                #{i.seq} · {i.slot_date}
              </strong>
              <small>{t(codeKey('inst', i.state))}</small>
            </span>
            <span>
              {i.booking_id && isId('bk', i.booking_id) ? (
                <a href={hrefFor('booking', i.booking_id)} data-testid="plan-instance-booking">
                  {t('m10.plan.openBooking')}
                </a>
              ) : i.proposal_id && isId('ng', i.proposal_id) ? (
                <a href={hrefFor('proposal', i.proposal_id)} data-testid="plan-instance-proposal">
                  {t('m10.plan.openProposal')}
                </a>
              ) : null}
            </span>
          </div>
        ))}
      </div>
      {p.status === 'active' && (
        <div class="card" data-testid="plan-next" data-available={String(p.next.available)} data-reason={p.next.reason ?? ''}>
          <h2>{t('m10.plan.next')}</h2>
          {p.next.slot_date && <p>{t('m10.plan.nextSlot', { date: p.next.slot_date, time: p.start_hm })}</p>}
          {p.next.available ? (
            <>
              <OfferNext
                plan={p}
                version={version}
                onDone={(m, pid) => {
                  setMsg(m);
                  setOffered(pid ?? null);
                  refresh();
                }}
              />
              <button type="button" class="btn secondary" disabled={pending} data-testid="plan-skip" onClick={() => void simple('skip')}>
                {t('m10.plan.skip')}
              </button>
            </>
          ) : (
            <p class="muted" data-testid="plan-next-reason">
              {t(codeKey('next', p.next.reason))}
            </p>
          )}
          {confirmEnd ? (
            <div class="notice warn" role="alertdialog" data-testid="plan-end-confirm">
              <p>{t('m10.plan.endConfirm')}</p>
              <div class="btn-row">
                <button type="button" class="btn secondary" onClick={() => setConfirmEnd(false)} disabled={pending}>
                  {t('confirm.cancel')}
                </button>
                <button type="button" class="btn danger" disabled={pending} data-testid="plan-end-yes" onClick={() => void simple('end')}>
                  {t('m10.plan.end')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" class="btn danger" data-testid="plan-end" onClick={() => setConfirmEnd(true)}>
              {t('m10.plan.end')}
            </button>
          )}
        </div>
      )}
      {msg && (
        <p class="notice" role="status" data-testid="plan-msg">
          {msg}
          {offered && (
            <>
              {' '}
              <a href={hrefFor('proposal', offered)} data-testid="plan-offered-link">
                {t('m10.plan.openProposal')}
              </a>
            </>
          )}
        </p>
      )}
      <a class="btn secondary" href="#/plans">
        {t('m10.plan.listTitle')}
      </a>
    </>
  );
}

/**
 * A01 (booking): the M10 entries, each shown only when the server's own read answers for this viewer:
 * the review entry (a reviewer of this booking), and — for the requester side of a closed visit — Book again
 * (a new direct request to the same companion through the accepted M05 rules) and Make recurring (the plan form).
 */
export function M10BookingPanel({ bookingId }: { bookingId: string }) {
  const { t } = useI18n();
  const valid = isId('bk', bookingId);
  const review = useM10<ReviewView>(valid ? `/api/bookings/${bookingId}/review` : null);
  const rebook = useM10<{ viewer: string; prefill: RebookPrefill }>(valid ? `/api/bookings/${bookingId}/rebook` : null);
  const [form, setForm] = useState(false);
  if (!valid) return null;
  const rv = review.status === 200 && review.data ? review.data : null;
  const showReview = rv !== null && rv.eligibility.state !== 'not_a_reviewer' && (rv.eligibility.state !== 'not_eligible' || rv.own !== null || rv.counterpart.review !== undefined);
  const prefill = rebook.status === 200 && rebook.data ? rebook.data.prefill : null;
  if (!showReview && !prefill) return null;
  return (
    <div class="card" data-testid="bk-m10">
      {showReview && (
        <a class="list-item" href={hrefFor('review', bookingId)} data-testid="bk-review-link" data-state={rv!.eligibility.state}>
          <span>
            <strong>{t('m10.title.review')}</strong>
            <small>{t(codeKey('elig', rv!.eligibility.state))}</small>
          </span>
          <span class="chevron">›</span>
        </a>
      )}
      {prefill && !form && (
        <div class="btn-row">
          <button type="button" class="btn secondary" data-testid="bk-rebook" onClick={() => setForm(true)}>
            {t('m10.rebook.open')}
          </button>
          <button
            type="button"
            class="btn secondary"
            data-testid="bk-make-recurring"
            onClick={() => {
              setPlanPrefill(prefill);
              location.hash = '#/plans';
            }}
          >
            {t('m10.plan.makeRecurring')}
          </button>
        </div>
      )}
      {prefill && form && <RebookForm bookingId={bookingId} prefill={prefill} onCancel={() => setForm(false)} />}
    </div>
  );
}

function RebookForm({ bookingId, prefill, onCancel }: { bookingId: string; prefill: RebookPrefill; onCancel: () => void }) {
  const { t } = useI18n();
  const profile = useLive<ProfileView>(`/api/companions/${prefill.profile_id}`);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [price, setPrice] = useState(String(prefill.price_fen / 100));
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const times = profile.status === 200 && profile.data ? profileStartTimes(profile.data, date, prefill.duration_min) : [];
  const yuan = parseYuan(price);
  const ok = date !== '' && times.includes(time) && yuan !== null;
  if (created)
    return (
      <p class="notice" role="status" data-testid="bk-rebook-done">
        {t('m10.rebook.sent')}{' '}
        <a href={hrefFor('proposal', created)} data-testid="bk-rebook-proposal">
          {t('m10.plan.openProposal')}
        </a>
      </p>
    );
  async function send() {
    if (!ok || pending) return;
    setPending(true);
    setMsg(null);
    const r = await write<{ proposal_id: string }>('POST', `/api/bookings/${bookingId}/rebook`, { start_local: `${date}T${time}`, duration_min: prefill.duration_min, price_fen: yuan! * 100, area_code: prefill.area_code });
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    const pid = (r.data as { proposal_id?: unknown } | null)?.proposal_id;
    if (r.status === 201 && isId('ng', pid)) return setCreated(pid);
    const e = errOf(r.data);
    setMsg(e.code === 'offer_not_yet_available' && typeof e.reason === 'string' ? t(codeKey('next', e.reason)) : t(m10ErrorKey(r.status, e.code, e.field)));
  }
  return (
    <div data-testid="bk-rebook-form">
      <h2>{t('m10.rebook.title')}</h2>
      <p class="muted">
        {codeLabel(t, 'category', prefill.category)} · {codeLabel(t, 'area', prefill.area_code)} · {t('m10.plan.minutes', { n: prefill.duration_min })}
      </p>
      <label class="field">
        <span>{t('neg.form.date')}</span>
        <input type="date" value={date} onInput={(e) => (setDate(e.currentTarget.value), setTime(''))} data-testid="bk-rebook-date" />
      </label>
      <label class="field">
        <span>{t('neg.form.time')}</span>
        <select value={time} onChange={(e) => setTime(e.currentTarget.value)} data-testid="bk-rebook-time">
          <option value="">{t('neg.form.choose')}</option>
          {times.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        {date && times.length === 0 && <small class="muted">{t('neg.form.noTimes')}</small>}
      </label>
      <label class="field">
        <span>{t('m10.plan.price')}</span>
        <input inputMode="numeric" value={price} onInput={(e) => setPrice(e.currentTarget.value)} data-testid="bk-rebook-price" />
      </label>
      <p class="muted">{t('m10.rebook.note')}</p>
      {msg && (
        <p class="error" role="alert" data-testid="bk-rebook-error">
          {msg}
        </p>
      )}
      <div class="btn-row">
        <button type="button" class="btn secondary" onClick={onCancel} disabled={pending}>
          {t('confirm.cancel')}
        </button>
        <button type="button" class="btn" disabled={!ok || pending} data-testid="bk-rebook-send" onClick={() => void send()}>
          {pending ? t('confirm.pending') : t('m10.rebook.send')}
        </button>
      </div>
    </div>
  );
}

/**
 * Q2 (AUTH-M10-B3): on a proposal the companion reads, "Leave this recurring plan" appears only when the server's
 * companion-only offers list (`GET /api/recurring-plans/offers`: own offered proposals on ACTIVE plans, as
 * proposal id + plan reference only) names this proposal. Leaving declines the own open offer through the accepted
 * path and ends the plan; the server revalidates everything.
 */
export function LeavePlan({ proposalId }: { proposalId: string }) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; offers: { proposal_id: string; plan_ref: string }[] }>(isId('ng', proposalId) ? '/api/recurring-plans/offers' : null);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  if (left)
    return (
      <p class="notice" role="status" data-testid="plan-left">
        {t('m10.plan.left')}
      </p>
    );
  if (live.status !== 200 || !live.data) return null;
  const offer = live.data.offers.find((o) => o.proposal_id === proposalId && isId('rp', o.plan_ref));
  if (!offer) return null;
  async function leave() {
    if (pending || !offer) return;
    setPending(true);
    setMsg(null);
    const r = await write('POST', `/api/recurring-plans/${offer.plan_ref}/leave`, {});
    setPending(false);
    setConfirm(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200) {
      setLeft(true);
      return;
    }
    setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
    live.reload();
  }
  return (
    <div class="card" data-testid="plan-leave-card">
      <p class="muted">{t('m10.plan.leaveHint')}</p>
      {confirm ? (
        <div class="btn-row">
          <button type="button" class="btn secondary" onClick={() => setConfirm(false)} disabled={pending}>
            {t('confirm.cancel')}
          </button>
          <button type="button" class="btn danger" disabled={pending} data-testid="plan-leave-yes" onClick={() => void leave()}>
            {t('m10.plan.leave')}
          </button>
        </div>
      ) : (
        <button type="button" class="btn secondary" data-testid="plan-leave" onClick={() => setConfirm(true)}>
          {t('m10.plan.leave')}
        </button>
      )}
      {msg && (
        <p class="error" role="alert" data-testid="plan-leave-error">
          {msg}
        </p>
      )}
    </div>
  );
}
