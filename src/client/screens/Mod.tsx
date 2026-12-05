// MOD 审核台（模拟）(WF_MOD, M03 T6) over the accepted T5 API. Shows only what the server's
// moderator projection contains: no requester or recipient names or ids, no addresses.
// `allowed_decisions` from the server is informational; the server re-checks every decision.
// A prohibited case NEVER shows an Approve button (also guarded here, independently of
// allowed_decisions): it can only be rejected.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { apiErrorMessage, codeLabel } from '../messages.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { RuleList, useOrderText } from './orderViews.tsx';
import { ModVisitQueue } from './ModVisits.tsx';

type Decision = 'approve' | 'reject';
export type CaseView = {
  case_id: string;
  case_status: string;
  severity: string;
  allowed_decisions: Decision[];
  reason_codes: { approve: string[]; reject: string[] };
  order_revision: number;
  rule_ids: string[];
  rules_version: string;
  relation: string;
  category: string;
  // open cases only
  description?: string;
  duration_min?: number | null;
  price_fen?: number | null;
  schedule_kind?: 'fixed' | 'flexible' | null;
  fixed_start?: string | null;
  window_from?: string | null;
  window_to?: string | null;
  window_band?: string | null;
  place_type?: string | null;
  city_code?: string;
  area_code?: string | null;
  // decided cases only
  decision?: Decision | null;
  reason_code?: string | null;
  decided_at?: string | null;
};

/** Approve is shown only for a review case the server lists as approvable. */
export function canShowApprove(k: Pick<CaseView, 'severity' | 'allowed_decisions'>): boolean {
  return k.severity === 'review' && k.allowed_decisions.includes('approve');
}

function NotModerator() {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid="mod-denied">
      <h2>{t('mod.denied.title')}</h2>
      <p>{t('mod.denied.body')}</p>
      <a class="btn secondary" href="#/me">
        {t('family.back')}
      </a>
    </div>
  );
}

function ModNotice() {
  const { t } = useI18n();
  return (
    <p class="notice" role="note" data-testid="mod-notice">
      {t('mod.notice')}
    </p>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const { t } = useI18n();
  return (
    <span class={severity === 'prohibited' ? 'badge warn' : 'badge'} data-severity={severity}>
      {codeLabel(t, 'severity', severity)}
    </span>
  );
}

export function ModDesk({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const live = useLive<{ open: CaseView[]; recent_decisions: CaseView[] }>('/api/mod/cases');
  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 401 || live.status === 403) return <NotModerator />;
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const { open, recent_decisions } = live.data;
  return (
    <>
      <ModNotice />
      {/* M07 (Batch 4): disputed / needs-review visits and incident reports (server projections only). */}
      <ModVisitQueue />
      {/* M08 (Batch 3): message-report review (server-checked authority and conflicts). */}
      <a class="btn secondary" href="#/mod-messages" data-testid="mod-messages-link">
        {t('modmsg.link')}
      </a>
      {/* M10 (Batch 3): account restrictions, reviews and appeals (server-checked authority and conflicts). */}
      <a class="btn secondary" href="#/mod-enforcement" data-testid="mod-enforcement-link">
        {t('m10.mod.enfLink')}
      </a>
      <a class="btn secondary" href="#/mod-reviews" data-testid="mod-reviews-link">
        {t('m10.mod.reviewsLink')}
      </a>
      <a class="btn secondary" href="#/mod-appeals" data-testid="mod-appeals-link">
        {t('m10.mod.appealsLink')}
      </a>
      <section class="card" data-testid="mod-open">
        <h2>
          {t('mod.open')} <span class="muted">({open.length})</span>
        </h2>
        {open.length === 0 && <p class="muted">{t('mod.empty')}</p>}
        {open.map((k) => (
          <a class="list-item" key={k.case_id} href={hrefFor('mod-case', k.case_id)} data-case={k.case_id}>
            <span>
              <strong>{codeLabel(t, 'category', k.category)}</strong>
              <small>{codeLabel(t, 'mod.relation', k.relation)}</small>
              <small>{k.rule_ids.map((r) => codeLabel(t, 'rule', r)).join(' · ')}</small>
            </span>
            <span class="list-end">
              <SeverityBadge severity={k.severity} />
              <span class="chevron">{t('orders.view')} ›</span>
            </span>
          </a>
        ))}
      </section>
      <section class="card" data-testid="mod-recent">
        <h2>{t('mod.recent')}</h2>
        {recent_decisions.length === 0 && <p class="muted">{t('mod.recentEmpty')}</p>}
        {recent_decisions.map((k) => (
          <a class="list-item" key={k.case_id} href={hrefFor('mod-case', k.case_id)} data-recent={k.case_id}>
            <span>
              <strong>{codeLabel(t, 'category', k.category)}</strong>
              <small>{k.reason_code ? codeLabel(t, 'reason', k.reason_code) : ''}</small>
            </span>
            <span class="badge">{t(k.decision === 'approve' ? 'mod.decision.approve' : 'mod.decision.reject')}</span>
          </a>
        ))}
      </section>
    </>
  );
}

export function ModCase({ caseId, refreshSession }: ScreenProps & { caseId: string }) {
  const { t } = useI18n();
  const text = useOrderText();
  const live = useLive<CaseView>(`/api/mod/cases/${caseId || '-'}`);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState<Decision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState<CaseView | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  useEffect(() => setOverride(null), [live.data]);

  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 401 || live.status === 403) return <NotModerator />;
  if (live.status === 404) {
    return (
      <div class="card empty" data-testid="case-denied">
        <h2>{t('order.denied.title')}</h2>
        <a class="btn secondary" href="#/mod">
          {t('mod.back')}
        </a>
      </div>
    );
  }
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const k = override ?? live.data;
  const showApprove = canShowApprove(k);
  const showReject = k.allowed_decisions.includes('reject');

  async function decide(decision: Decision) {
    if (busy.current) return; // double-click guard
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const body = decision === 'approve' ? { decision, reasonCode: 'within_scope', orderRevision: k.order_revision } : { decision, reasonCode: reason, orderRevision: k.order_revision };
      const res = await api.post<CaseView>(`/api/mod/cases/${k.case_id}/decision`, body);
      if (res.status === 200 && res.data) {
        setOverride(res.data);
        setConfirming(null);
        setDone(true);
      } else if (res.status === 401) {
        void refreshSession();
      } else {
        setError(apiErrorMessage(t, res.status, res.data).message);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <ModNotice />
      <div class="card" data-testid="case-detail">
        <div class="row">
          <SeverityBadge severity={k.severity} />
          <span class="badge" data-case-status={k.case_status}>
            {codeLabel(t, 'mod.caseStatus', k.case_status)}
          </span>
        </div>
        <p class="muted">{codeLabel(t, 'mod.relation', k.relation)}</p>
        <h3 class="sub-title">{t('screen.rules')}</h3>
        <RuleList ruleIds={k.rule_ids} />
        <p class="sim-badge">{t('screen.note')}</p>
      </div>
      <div class="card" data-testid="case-content">
        <h2>{t('mod.content')}</h2>
        <div class="row">
          <span>{t('order.category')}</span>
          <strong>{codeLabel(t, 'category', k.category)}</strong>
        </div>
        {k.description !== undefined && (
          <>
            <div class="row">
              <span>{t('order.duration')}</span>
              <strong>{text.duration(k.duration_min ?? null)}</strong>
            </div>
            <div class="row wrap">
              <span>{t('order.schedule')}</span>
              <strong>
                {text.schedule({
                  schedule_kind: k.schedule_kind ?? null,
                  fixed_start: k.fixed_start ?? null,
                  window_from: k.window_from ?? null,
                  window_to: k.window_to ?? null,
                  window_band: k.window_band ?? null,
                })}
              </strong>
            </div>
            <div class="row">
              <span>{t('order.area')}</span>
              <strong>{text.area({ city_code: k.city_code ?? 'beijing', area_code: k.area_code ?? null })}</strong>
            </div>
            <div class="row">
              <span>{t('order.place')}</span>
              <strong>{text.place(k.place_type ?? null)}</strong>
            </div>
            <div class="row">
              <span>{t('order.price')}</span>
              <strong>{text.price(k.price_fen ?? null)}</strong>
            </div>
            <h3 class="sub-title">{t('order.description')}</h3>
            {/* User-entered fictional text: plain text node, never HTML. */}
            <p class="bio" data-testid="case-description">
              {k.description || t('order.noDescription')}
            </p>
          </>
        )}
        {k.decision && (
          <p data-testid="case-decision">
            <strong>{t(k.decision === 'approve' ? 'mod.decision.approve' : 'mod.decision.reject')}</strong>
            {k.reason_code ? ` · ${codeLabel(t, 'reason', k.reason_code)}` : ''}
          </p>
        )}
      </div>

      {done && (
        <p class="notice" role="status">
          {t('mod.decided')}
        </p>
      )}
      {error && !confirming && (
        <p class="error" role="alert" data-testid="case-error">
          {error}
        </p>
      )}
      {k.severity === 'prohibited' && k.case_status === 'open' && <p class="muted">{t('mod.prohibitedOnly')}</p>}
      {showApprove || showReject ? (
        <div class="card" data-testid="case-actions">
          {showApprove && (
            <button type="button" class="btn" onClick={() => setConfirming('approve')} disabled={pending} data-testid="case-approve">
              {t('mod.approve')}
            </button>
          )}
          {showReject && (
            <>
              <label class="field">
                <span>{t('mod.reasonLabel')}</span>
                <select value={reason} onChange={(e) => setReason(e.currentTarget.value)} data-testid="case-reason">
                  <option value="">{t('form.choose')}</option>
                  {k.reason_codes.reject.map((r) => (
                    <option key={r} value={r}>
                      {codeLabel(t, 'reason', r)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" class="btn danger" onClick={() => setConfirming('reject')} disabled={pending || reason === ''} data-testid="case-reject">
                {t('mod.reject')}
              </button>
            </>
          )}
        </div>
      ) : (
        <p class="muted" data-testid="case-no-decision">
          {t('mod.noDecision')}
        </p>
      )}
      <a class="btn secondary" href="#/mod">
        {t('mod.back')}
      </a>
      {confirming && (
        <ActionConfirm
          title={t(confirming === 'approve' ? 'mod.confirm.approve.title' : 'mod.confirm.reject.title')}
          confirmLabel={t(confirming === 'approve' ? 'mod.approve' : 'mod.reject')}
          danger={confirming === 'reject'}
          pending={pending}
          error={error}
          onCancel={() => {
            setConfirming(null);
            setError(null);
          }}
          onConfirm={() => decide(confirming)}
        >
          <p>{confirming === 'approve' ? t('mod.confirm.approve.body') : t('mod.confirm.reject.body', { reason: codeLabel(t, 'reason', reason) })}</p>
        </ActionConfirm>
      )}
    </>
  );
}
