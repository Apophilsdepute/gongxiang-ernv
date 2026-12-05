// M10 Batch 3 (PR-024/025; M10_PLAN.md §C.6, §Q.6; Q1): 申诉 (#/appeals, #/appeal/<id>).
// - #/appeals lists the viewer's own appealable removals (G3: own posts, comments and reviews) from the server's
//   shared eligibility predicate; restrictions are appealed from 账户状态 (#/enforcement). A listed item is not
//   authorization: filing revalidates in the transaction (a superseded, overturned or expired decision refuses).
// - #/appeal/<id> shows the viewer's own appeal and its outcome only (no moderator, reporter or evidence data).
import { useRef, useState } from 'preact/hooks';
import { APPEAL_STATEMENT_MAX } from '../../domain/enforcement.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { type AppealView, codeKey, type EligibleAppeal, errOf, isId, m10ErrorKey, newClientId, useM10, write } from '../m10.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Loading, reasonKey } from './Community.tsx';

export type AppealTarget = 'enforcement' | 'content_decision' | 'review_decision';

/** The localized reason of a decision being appealed (each target kind has its own vocabulary). */
export function decisionReason(t: (k: MessageKey) => string, kind: string, code: string | null | undefined): string {
  if (!code) return '';
  if (kind === 'content_decision' || kind === 'post' || kind === 'comment') return t(reasonKey(code));
  if (kind === 'enforcement') return t(codeKey('susp', code));
  return t(codeKey('reason', code));
}

/** The appeal form for one decision. The server decides eligibility; this only collects the statement. */
export function AppealForm({ targetKind, targetId, onFiled }: { targetKind: AppealTarget; targetId: string; onFiled?: (id: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [filed, setFiled] = useState<string | null>(null);
  const clientId = useRef(newClientId());
  if (filed)
    return (
      <p class="notice" role="status" data-testid="appeal-filed">
        {t('m10.appeal.filed')}{' '}
        <a href={hrefFor('appeal', filed)} data-testid="appeal-filed-link">
          {t('m10.appeal.view')}
        </a>
      </p>
    );
  if (!open)
    return (
      <button type="button" class="btn secondary" data-testid="appeal-open" onClick={() => setOpen(true)}>
        {t('m10.appeal.start')}
      </button>
    );
  const ok = text.trim().length > 0 && text.length <= APPEAL_STATEMENT_MAX;
  async function submit() {
    if (!ok || pending) return;
    setPending(true);
    setMsg(null);
    const r = await write<{ appeal_id: string }>('POST', '/api/appeals', { client_id: clientId.current, target_kind: targetKind, target_id: targetId, statement: text.trim() });
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    const id = (r.data as { appeal_id?: unknown } | null)?.appeal_id;
    if ((r.status === 201 || r.status === 200) && isId('ap', id)) {
      setFiled(id);
      onFiled?.(id);
      return;
    }
    setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
  }
  return (
    <div data-testid="appeal-form">
      <label class="field">
        <span>{t('m10.appeal.statement')}</span>
        <textarea maxLength={APPEAL_STATEMENT_MAX} value={text} onInput={(e) => setText(e.currentTarget.value)} data-testid="appeal-text" />
        <small class="muted">
          {text.length}/{APPEAL_STATEMENT_MAX}
        </small>
      </label>
      <p class="muted">{t('m10.appeal.note')}</p>
      {msg && (
        <p class="error" role="alert" data-testid="appeal-error">
          {msg}
        </p>
      )}
      <div class="btn-row">
        <button type="button" class="btn secondary" onClick={() => setOpen(false)} disabled={pending}>
          {t('confirm.cancel')}
        </button>
        <button type="button" class="btn" disabled={!ok || pending} data-testid="appeal-submit" onClick={() => void submit()}>
          {pending ? t('confirm.pending') : t('m10.appeal.submit')}
        </button>
      </div>
    </div>
  );
}

/** One line of appeal state (pending / the outcome). */
export function AppealState({ appeal }: { appeal: { id: string; status: string; outcome: string | null } }) {
  const { t } = useI18n();
  return (
    <p data-testid="appeal-state" data-status={appeal.status} data-outcome={appeal.outcome ?? ''}>
      <span class="badge">{t(appeal.status === 'pending' ? 'm10.appeal.pending' : codeKey('outcome', appeal.outcome))}</span>{' '}
      {isId('ap', appeal.id) && (
        <a href={hrefFor('appeal', appeal.id)} data-testid="appeal-link">
          {t('m10.appeal.view')}
        </a>
      )}
    </p>
  );
}

export function Appeals(_: ScreenProps) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; items: EligibleAppeal[] }>('/api/appeals/eligible');
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const items = live.data.items;
  return (
    <>
      <p class="muted">{t('m10.appeal.listHint')}</p>
      <div class="card" data-testid="appeal-list">
        <h2>{t('m10.appeal.listTitle')}</h2>
        {items.length === 0 && (
          <p class="muted" data-testid="appeal-empty">
            {t('m10.appeal.empty')}
          </p>
        )}
        {items.map((i) => (
          <div class="list-item m10-stack" key={i.target_id} data-testid="appeal-item" data-kind={i.target_kind} data-content={i.content_kind} data-appealable={String(i.appealable)}>
            <span>
              <strong>{t(codeKey('content', i.content_kind))}</strong>
              <small>
                {decisionReason(t, i.content_kind, i.reason_code)} · {beijingTime(i.decided_at)}
              </small>
              <small class="muted">{t('m10.appeal.deadline', { at: beijingTime(i.appeal_deadline) })}</small>
            </span>
            {i.appeal ? <AppealState appeal={i.appeal} /> : i.appealable ? <AppealForm targetKind={i.target_kind} targetId={i.target_id} onFiled={() => live.reload()} /> : <small class="muted">{t('m10.appeal.closed')}</small>}
          </div>
        ))}
      </div>
      <a class="btn secondary" href="#/enforcement" data-testid="appeal-to-enforcement">
        {t('m10.enf.title')}
      </a>
    </>
  );
}

export function AppealDetail({ appealId }: ScreenProps & { appealId: string }) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; appeal: AppealView }>(isId('ap', appealId) ? `/api/appeals/${appealId}` : null);
  if (!isId('ap', appealId)) return <Loading status={404} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const a = live.data.appeal;
  return (
    <>
      <div class="card" data-testid="appeal-detail" data-status={a.status} data-outcome={a.outcome ?? ''}>
        <h2>{t(codeKey('target', a.target_kind))}</h2>
        <p class="muted">{t('m10.appeal.filedAt', { at: beijingTime(a.created_at) })}</p>
        <p>
          <span class="badge">{t(a.status === 'pending' ? 'm10.appeal.pending' : codeKey('outcome', a.outcome))}</span>
        </p>
        {a.status !== 'pending' && <p data-testid="appeal-outcome-text">{t(codeKey('outcomeText', a.outcome))}</p>}
        {a.outcome_reason && <p class="muted">{t(codeKey('block', a.outcome_reason))}</p>}
        {a.decided_at && <p class="muted">{t('m10.appeal.decidedAt', { at: beijingTime(a.decided_at) })}</p>}
      </div>
      <a class="btn secondary" href="#/appeals">
        {t('m10.appeal.listTitle')}
      </a>
    </>
  );
}
