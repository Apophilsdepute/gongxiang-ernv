// M10 Batch 3 (PR-023; M10_PLAN.md §C.3, §Q.3): 评价审核 (#/mod-reviews), moderators only.
// - Held reviews (privacy screen) and reported reviews; the server leaves out reviews the moderator is involved in.
//   Each item shows the review itself, the matched privacy rule ids and the report reasons — never the author's or
//   a reporter's identity. Decisions: approve / reject a held review; keep / remove a reported one (with a reason).
import { useState } from 'preact/hooks';
import { REVIEW_REMOVE_REASONS } from '../../domain/reviews.ts';
import { useI18n } from '../i18n.ts';
import { codeKey, errOf, m10ErrorKey, type ModReview, useM10, write } from '../m10.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Loading } from './Community.tsx';

function Item({ r, onDone }: { r: ModReview; onDone: (msg: string) => void }) {
  const { t } = useI18n();
  const held = r.status === 'held';
  const actions = held ? ['approve_held', 'reject_held'] : ['keep', 'remove'];
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const needsReason = action === 'reject_held' || action === 'remove';
  const ok = action !== '' && (!needsReason || reason !== '');
  async function decide() {
    if (!ok || pending) return;
    setPending(true);
    setMsg(null);
    const body: Record<string, unknown> = { expected_version: r.version, action };
    if (needsReason) body.reason_code = reason;
    const res = await write('POST', `/api/mod/reviews/${r.id}/decide`, body);
    setPending(false);
    if (res.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (res.kind !== 'done') return;
    if (res.status === 200) return onDone(t('m10.mod.decided'));
    setMsg(t(m10ErrorKey(res.status, errOf(res.data).code, errOf(res.data).field)));
  }
  return (
    <div class="card" data-testid="mrv-item" data-id={r.id} data-status={r.status}>
      <p>
        <span class="badge warn">{t(held ? 'm10.mod.held' : 'm10.mod.reportedReview')}</span> <small class="muted">{t(codeKey('side', r.side))}</small>
      </p>
      <p>
        {'★'.repeat(r.stars)} <small class="muted">{beijingTime(r.created_at)}</small>
      </p>
      {r.tags.length > 0 && <p class="muted">{r.tags.map((x) => t(codeKey('tag', x))).join(' · ')}</p>}
      {r.text && (
        <p class="m9-text" data-testid="mrv-text">
          {r.text}
        </p>
      )}
      <p class="muted" data-testid="mrv-rules">
        {t('m9.mod.rules')}
        {r.rule_ids.join(', ') || '—'}
      </p>
      <p class="muted" data-testid="mrv-reports">
        {t('m9.mod.reports')}
        {r.reports.map((x) => t(codeKey('rreport', x.reason))).join(' · ') || '—'}
      </p>
      <label class="field">
        <span>{t('m10.mod.decision')}</span>
        <select value={action} onChange={(e) => setAction(e.currentTarget.value)} data-testid="mrv-action">
          <option value="">{t('neg.form.choose')}</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {t(codeKey('raction', a))}
            </option>
          ))}
        </select>
      </label>
      {needsReason && (
        <label class="field">
          <span>{t('m10.mod.reason')}</span>
          <select value={reason} onChange={(e) => setReason(e.currentTarget.value)} data-testid="mrv-reason">
            <option value="">{t('neg.form.choose')}</option>
            {REVIEW_REMOVE_REASONS.map((x) => (
              <option key={x} value={x}>
                {t(codeKey('reason', x))}
              </option>
            ))}
          </select>
        </label>
      )}
      {msg && (
        <p class="error" role="alert" data-testid="mrv-error">
          {msg}
        </p>
      )}
      <button type="button" class="btn" disabled={!ok || pending} data-testid="mrv-decide" onClick={() => void decide()}>
        {pending ? t('confirm.pending') : t('m10.mod.submit')}
      </button>
    </div>
  );
}

export function ModReviews(_: ScreenProps) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; items: ModReview[] }>('/api/mod/reviews');
  const [note, setNote] = useState<string | null>(null);
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const items = live.data.items;
  return (
    <>
      {note && (
        <p class="notice" role="status" data-testid="mrv-note">
          {note}
        </p>
      )}
      <p class="muted">{t('m10.mod.reviewsHint')}</p>
      {items.length === 0 && (
        <div class="card">
          <p class="muted" data-testid="mrv-empty">
            {t('m10.mod.empty')}
          </p>
        </div>
      )}
      {items.map((r) => (
        <Item
          key={`${r.id}-${r.version}`}
          r={r}
          onDone={(m) => {
            setNote(m);
            live.reload();
          }}
        />
      ))}
    </>
  );
}
