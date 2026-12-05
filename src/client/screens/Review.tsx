// M10 Batch 3 (PR-023; M10_PLAN.md §C.3, §Q.3, §Q.4): 评价 (#/review/<booking id>).
// - Double-blind: the viewer writes their own review while the window is open; neither side sees the other's
//   until both have submitted or the window closes. A held review reads "pending review" to its author only.
// - After release the counterpart's review (G1: with its id, only when the viewer may read it) can be reported.
// - A removed own review shows the decision's reason and, when appealable now (the shared Q1 predicate, G2),
//   the appeal form. Everything is decided on the server; nothing here is authorization.
import { useRef, useState } from 'preact/hooks';
import { REVIEW_REPORT_REASONS, REVIEW_TAGS, REVIEW_TAGS_MAX, REVIEW_TEXT_MAX, type ReviewSide } from '../../domain/reviews.ts';
import { useI18n } from '../i18n.ts';
import { codeKey, errOf, isId, m10ErrorKey, newClientId, type PublicReviews as PublicReviewsView, type ReviewView, useM10, write } from '../m10.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { AppealForm, AppealState } from './Appeal.tsx';
import { Loading } from './Community.tsx';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));

function ReviewForm({ bookingId, side, onDone }: { bookingId: string; side: ReviewSide; onDone: () => void }) {
  const { t } = useI18n();
  const [n, setN] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const clientId = useRef(newClientId());
  const ok = n >= 1 && n <= 5 && text.length <= REVIEW_TEXT_MAX;
  const toggle = (tag: string) => setTags((cur) => (cur.includes(tag) ? cur.filter((x) => x !== tag) : cur.length < REVIEW_TAGS_MAX ? [...cur, tag] : cur));
  async function submit() {
    if (!ok || pending) return;
    setPending(true);
    setMsg(null);
    const body: Record<string, unknown> = { client_id: clientId.current, stars: n, tags };
    if (side === 'client_to_companion' && text.trim() !== '') body.text = text.trim();
    const r = await write('POST', `/api/bookings/${bookingId}/review`, body);
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200 || r.status === 201) return onDone();
    setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
  }
  return (
    <div class="card" data-testid="review-form" data-side={side}>
      <h2>{t(side === 'client_to_companion' ? 'm10.rv.formCompanion' : 'm10.rv.formClient')}</h2>
      <p class="muted">{t('m10.rv.blindNote')}</p>
      <div class="row wrap" role="radiogroup" aria-label={t('m10.rv.stars')}>
        {[1, 2, 3, 4, 5].map((s) => (
          <button key={s} type="button" role="radio" aria-checked={n === s} class={n === s ? 'btn small' : 'btn secondary small'} data-testid="review-star" data-value={s} onClick={() => setN(s)}>
            {stars(s).slice(0, s)} {s}
          </button>
        ))}
      </div>
      <p class="muted">{t('m10.rv.tags', { n: REVIEW_TAGS_MAX })}</p>
      <div class="row wrap">
        {REVIEW_TAGS[side].map((tag) => (
          <button key={tag} type="button" aria-pressed={tags.includes(tag)} class={tags.includes(tag) ? 'btn small' : 'btn secondary small'} data-testid="review-tag" data-tag={tag} onClick={() => toggle(tag)}>
            {t(codeKey('tag', tag))}
          </button>
        ))}
      </div>
      {side === 'client_to_companion' && (
      <label class="field">
        <span>{t('m10.rv.text')}</span>
        <textarea maxLength={REVIEW_TEXT_MAX} value={text} onInput={(e) => setText(e.currentTarget.value)} data-testid="review-text" />
        <small class="muted">
          {text.length}/{REVIEW_TEXT_MAX} · {t('m10.rv.privacyNote')}
        </small>
      </label>
      )}
      {msg && (
        <p class="error" role="alert" data-testid="review-error">
          {msg}
        </p>
      )}
      <button type="button" class="btn" disabled={!ok || pending} data-testid="review-submit" onClick={() => void submit()}>
        {pending ? t('confirm.pending') : t('m10.rv.submit')}
      </button>
    </div>
  );
}

function ReportReview({ reviewId }: { reviewId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const clientId = useRef(newClientId());
  if (done)
    return (
      <p class="notice" role="status" data-testid="review-reported">
        {t('m10.rv.reported')}
      </p>
    );
  if (!open)
    return (
      <button type="button" class="btn secondary small" data-testid="review-report-open" onClick={() => setOpen(true)}>
        {t('m10.rv.report')}
      </button>
    );
  async function submit() {
    if (!reason || pending) return;
    setPending(true);
    setMsg(null);
    const r = await write('POST', `/api/reviews/${reviewId}/report`, { client_id: clientId.current, reason });
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200 || r.status === 201) return setDone(true);
    setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
  }
  return (
    <div data-testid="review-report-form">
      <label class="field">
        <span>{t('m10.rv.reportReason')}</span>
        <select value={reason} onChange={(e) => setReason(e.currentTarget.value)} data-testid="review-report-reason">
          <option value="">{t('neg.form.choose')}</option>
          {REVIEW_REPORT_REASONS.map((r) => (
            <option key={r} value={r}>
              {t(codeKey('rreport', r))}
            </option>
          ))}
        </select>
      </label>
      {msg && (
        <p class="error" role="alert" data-testid="review-report-error">
          {msg}
        </p>
      )}
      <div class="btn-row">
        <button type="button" class="btn secondary" onClick={() => setOpen(false)} disabled={pending}>
          {t('confirm.cancel')}
        </button>
        <button type="button" class="btn" disabled={!reason || pending} data-testid="review-report-submit" onClick={() => void submit()}>
          {t('m10.rv.reportSubmit')}
        </button>
      </div>
    </div>
  );
}

export function Review({ bookingId }: ScreenProps & { bookingId: string }) {
  const { t } = useI18n();
  const valid = isId('bk', bookingId);
  const live = useM10<ReviewView>(valid ? `/api/bookings/${bookingId}/review` : null);
  if (!valid) return <Loading status={404} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const v = live.data;
  const e = v.eligibility;
  return (
    <>
      <div class="card" data-testid="review-eligibility" data-state={e.state}>
        <p>{t(codeKey('elig', e.state))}</p>
        {e.window_ends_at && e.state === 'open' && <p class="muted">{t('m10.rv.windowEnds', { at: beijingTime(e.window_ends_at) })}</p>}
      </div>
      {e.state === 'open' && e.side && !v.own && <ReviewForm bookingId={bookingId} side={e.side} onDone={() => live.reload()} />}
      {v.own && (
        <div class="card" data-testid="review-own" data-status={v.own.status}>
          <h2>{t('m10.rv.own')}</h2>
          <p>
            <span class="m10-stars">{stars(v.own.stars)}</span> <span class="badge">{t(codeKey('own', v.own.status))}</span>
          </p>
          {v.own.tags.length > 0 && <p class="muted">{v.own.tags.map((x) => t(codeKey('tag', x))).join(' · ')}</p>}
          {v.own.text && <p class="m9-text">{v.own.text}</p>}
          {v.own.removal && (
            <div data-testid="review-removal" data-appealable={String(v.own.removal.appealable)}>
              <p class="muted">
                {t('m10.rv.removedReason')}
                {v.own.removal.reason_code ? t(codeKey('reason', v.own.removal.reason_code)) : '—'}
              </p>
              {v.own.removal.appeal ? (
                <AppealState appeal={v.own.removal.appeal} />
              ) : v.own.removal.appealable ? (
                <>
                  <p class="muted">{t('m10.appeal.deadline', { at: beijingTime(v.own.removal.appeal_deadline) })}</p>
                  <AppealForm targetKind="review_decision" targetId={v.own.removal.decision_id} onFiled={() => live.reload()} />
                </>
              ) : (
                <p class="muted">{t('m10.appeal.closed')}</p>
              )}
            </div>
          )}
        </div>
      )}
      <div class="card" data-testid="review-counterpart" data-submitted={String(v.counterpart.submitted)} data-shown={String(Boolean(v.counterpart.review))}>
        <h2>{t('m10.rv.counterpart')}</h2>
        {v.counterpart.review ? (
          <>
            <p>
              <span class="m10-stars">{stars(v.counterpart.review.stars)}</span> <small class="muted">{v.counterpart.review.month}</small>
            </p>
            {v.counterpart.review.tags.length > 0 && <p class="muted">{v.counterpart.review.tags.map((x) => t(codeKey('tag', x))).join(' · ')}</p>}
            {v.counterpart.review.text && <p class="m9-text">{v.counterpart.review.text}</p>}
            {isId('rv', v.counterpart.review.id) && <ReportReview reviewId={v.counterpart.review.id} />}
          </>
        ) : (
          <p class="muted">{t(v.counterpart.submitted ? 'm10.rv.counterpartSubmitted' : 'm10.rv.counterpartNone')}</p>
        )}
      </div>
      <a class="btn secondary" href={hrefFor('booking', bookingId)} data-testid="review-back">
        {t('m10.rv.back')}
      </a>
    </>
  );
}

/** C05: a companion's public reviews (client → companion only, ≥3 released; anonymous, month only). */
export function PublicReviews({ profileId }: { profileId: string }) {
  const { t } = useI18n();
  const valid = /^[a-z0-9-]{1,64}$/.test(profileId);
  const live = useM10<PublicReviewsView>(valid ? `/api/companions/${profileId}/reviews` : null);
  if (!valid || live.status !== 200 || !live.data) return null;
  const v = live.data;
  return (
    <div class="card" data-testid="public-reviews" data-state={v.state}>
      <h2>{t('m10.rv.publicTitle')}</h2>
      {v.state === 'few_reviews' ? (
        <p class="muted" data-testid="public-reviews-few">
          {t('m10.rv.few')}
        </p>
      ) : (
        <>
          <p data-testid="public-reviews-aggregate">
            <span class="m10-stars">{stars(Math.round(v.aggregate.average))}</span> {t('m10.rv.aggregate', { avg: v.aggregate.average.toFixed(1), n: v.aggregate.count })}
          </p>
          {Object.keys(v.aggregate.tags).length > 0 && (
            <p class="muted">
              {Object.entries(v.aggregate.tags)
                .map(([k, n]) => `${t(codeKey('tag', k))} × ${n}`)
                .join(' · ')}
            </p>
          )}
          {v.items.map((i, idx) => (
            <div class="list-item m10-stack" key={idx} data-testid="public-review">
              <span>
                <strong class="m10-stars">{stars(i.stars)}</strong> <small class="muted">{i.month}</small>
                {i.tags.length > 0 && <small>{i.tags.map((x) => t(codeKey('tag', x))).join(' · ')}</small>}
                {i.text && <small class="m9-text">{i.text}</small>}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
