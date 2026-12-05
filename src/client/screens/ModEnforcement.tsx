// M10 Batch 3 (PR-024; M10_PLAN.md §C.4, §Q.5; G4): 账户处置审核 (#/mod-enforcement), moderators only.
// - The queue and each item come from the server, which already leaves out items the moderator is conflicted on
//   (403 on direct access). Subjects appear by display name and status only; signals by kind, never reporters.
// - Confirming a suspension needs a reason and one substantiated evidence item: the choices are the server's
//   evidence candidates (G4), filtered with the same rule decide applies, and decide revalidates in its transaction.
// - Lift ends an active moderator-reviewable restriction early: it addresses the ACTION id (`ea-…`), not the review
//   item. Nothing here is authorization.
// - Each opened item is a distinct selection (a generation); a decision that completes after the moderator has moved
//   on closes and reports only its own selection (the M09 moderation race, AUTH-M09-POSTMERGE-FIX-1).
// - Writes carry the version the moderator was shown when the item opened, so a change in between is refused as
//   stale instead of being decided silently.
import { useRef, useState } from 'preact/hooks';
import { type MessageKey, useI18n } from '../i18n.ts';
import { codeKey, errOf, type EvidenceCandidate, isId, m10ErrorKey, type ModItem, useM10, useShownVersion, write } from '../m10.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime, dynKey } from '../visit.ts';
import { Loading } from './Community.tsx';

const SUSPENSION_REASONS = ['safety', 'conduct', 'harassment', 'off_platform_payment', 'repeated_violations'] as const;
const DURATIONS = ['7', '14', '30', ''] as const;

/** A candidate's category in the words of its own source (incident, M09 decision, M08 report, M10 review). */
const CATEGORY_PREFIX: Record<EvidenceCandidate['kind'], string> = {
  incident: 'incident.category.',
  content_decision: 'm9.reason.',
  message_report: 'report.cat.',
  review: 'm10.reason.',
};
const evidenceCategory = (c: EvidenceCandidate): MessageKey => dynKey(`${CATEGORY_PREFIX[c.kind]}${c.category ?? ''}`, 'm10.evidence.other');

function Detail({ id, onDone }: { id: string; onDone: (msg: string) => void }) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; item: ModItem }>(`/api/mod/enforcement/${id}`);
  const [decision, setDecision] = useState('');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [duration, setDuration] = useState('7');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const shown = useShownVersion(live.data, live.data?.item.version ?? null);
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const it = live.data.item;
  const refused = (status: number, data: unknown) => {
    const e = errOf(data);
    setMsg(t(m10ErrorKey(status, e.code, e.field)));
    shown.refresh(); // the refreshed item is shown again before the next decision
    live.reload();
  };
  const candidates = it.evidence_candidates ?? [];
  const suspend = decision === 'confirm_suspension';
  const ok = decision !== '' && (!suspend || (reason !== '' && evidence !== ''));
  async function decide() {
    if (!ok || pending) return;
    setPending(true);
    setMsg(null);
    const body: Record<string, unknown> = { expected_version: shown.version ?? it.version, decision };
    if (suspend) {
      const [kind, eid] = evidence.split('|');
      body.reason_code = reason;
      body.evidence_kind = kind;
      body.evidence_id = eid;
      body.duration_days = duration === '' ? null : Number(duration);
    }
    const r = await write('POST', `/api/mod/enforcement/${it.id}/decide`, body);
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200) return onDone(t('m10.mod.decided'));
    refused(r.status, r.data);
  }
  async function lift() {
    const actionId = it.action?.id;
    if (pending || !isId('ea', actionId)) return;
    setPending(true);
    setMsg(null);
    const r = await write('POST', `/api/mod/enforcement/${actionId}/lift`, {});
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200) return onDone(t('m10.mod.lifted'));
    refused(r.status, r.data);
  }
  return (
    <div class="card" data-testid="enf-item" data-id={it.id} data-status={it.status} data-trigger={it.trigger}>
      <h2>
        {it.subject.display_name} <span class="badge warn">{t(codeKey('trigger', it.trigger))}</span>
      </h2>
      <p class="muted">
        {t('m10.mod.subjectStatus')}
        {t(it.subject.status === 'active' ? 'm10.enf.active' : 'm10.enf.restricted')} · {beijingTime(it.created_at)}
      </p>
      {it.action && (
        <p data-testid="enf-item-action" data-active={String(it.action.active)}>
          {t(codeKey('kind', it.action.kind))} · {t(it.action.active ? 'm10.enf.inEffect' : 'm10.enf.ended')} · {beijingTime(it.action.starts_at)} → {it.action.ends_at ? beijingTime(it.action.ends_at) : t('m10.enf.noEnd')}
        </p>
      )}
      {it.incident && (
        <p class="muted" data-testid="enf-item-incident">
          {t('m10.mod.incident')}
          {t(dynKey(`incident.category.${it.incident.category}`, 'm10.evidence.incident'))} · {t(dynKey(`incident.severity.${it.incident.severity}`, 'm10.evidence.incident'))}
        </p>
      )}
      <p class="muted" data-testid="enf-item-signals">
        {t('m10.mod.signals')}
        {it.signals.map((s) => `${t(codeKey('signal', s.source_kind))}${s.qualified ? '' : ` (${t('m10.mod.unqualified')})`}`).join(' · ') || '—'}
      </p>
      {it.decision ? (
        <p data-testid="enf-item-decision">
          {t(codeKey('decision', it.decision.decision))} · {beijingTime(it.decision.decided_at)}
        </p>
      ) : (
        <div data-testid="enf-decide-form">
          <label class="field">
            <span>{t('m10.mod.decision')}</span>
            <select value={decision} onChange={(e) => setDecision(e.currentTarget.value)} data-testid="enf-decision">
              <option value="">{t('neg.form.choose')}</option>
              {['confirm_suspension', 'release_early', 'no_further_action'].map((d) => (
                <option key={d} value={d}>
                  {t(codeKey('decision', d))}
                </option>
              ))}
            </select>
          </label>
          {suspend && (
            <>
              <label class="field">
                <span>{t('m10.mod.reason')}</span>
                <select value={reason} onChange={(e) => setReason(e.currentTarget.value)} data-testid="enf-reason">
                  <option value="">{t('neg.form.choose')}</option>
                  {SUSPENSION_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {t(codeKey('susp', r))}
                    </option>
                  ))}
                </select>
              </label>
              <label class="field">
                <span>{t('m10.mod.evidence')}</span>
                <select value={evidence} onChange={(e) => setEvidence(e.currentTarget.value)} data-testid="enf-evidence">
                  <option value="">{t('neg.form.choose')}</option>
                  {candidates.map((c) => (
                    <option key={`${c.kind}|${c.id}`} value={`${c.kind}|${c.id}`}>
                      {t(codeKey('evidence', c.kind))}
                      {c.category ? ` · ${t(evidenceCategory(c))}` : ''} · {beijingTime(c.at)}
                    </option>
                  ))}
                </select>
                {candidates.length === 0 && (
                  <small class="muted" data-testid="enf-no-evidence">
                    {t('m10.mod.noEvidence')}
                  </small>
                )}
              </label>
              <label class="field">
                <span>{t('m10.mod.duration')}</span>
                <select value={duration} onChange={(e) => setDuration(e.currentTarget.value)} data-testid="enf-duration">
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d === '' ? t('m10.mod.untilLifted') : t('m10.mod.days', { n: d })}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button type="button" class="btn" disabled={!ok || pending} data-testid="enf-decide" onClick={() => void decide()}>
            {pending ? t('confirm.pending') : t('m10.mod.submit')}
          </button>
        </div>
      )}
      {it.action?.active && isId('ea', it.action.id) && (
        <button type="button" class="btn secondary" disabled={pending} data-testid="enf-lift" onClick={() => void lift()}>
          {t('m10.mod.lift')}
        </button>
      )}
      {msg && (
        <p class="error" role="alert" data-testid="enf-error">
          {msg}
        </p>
      )}
    </div>
  );
}

export function ModEnforcement(_: ScreenProps) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; items: ModItem[] }>('/api/mod/enforcement');
  const [open, setOpen] = useState<{ id: string; gen: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const gen = useRef(0);
  const current = useRef<number | null>(null);
  const select = (id: string | null) => {
    gen.current += 1;
    current.current = id === null ? null : gen.current;
    setOpen(id === null ? null : { id, gen: gen.current });
  };
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const items = live.data.items;
  return (
    <>
      {note && (
        <p class="notice" role="status" data-testid="enf-note">
          {note}
        </p>
      )}
      <div class="card" data-testid="enf-queue">
        <h2>{t('m10.mod.enfQueue')}</h2>
        {items.length === 0 && (
          <p class="muted" data-testid="enf-queue-empty">
            {t('m10.mod.empty')}
          </p>
        )}
        {items.map((i) => (
          <button
            type="button"
            class="list-item"
            key={i.id}
            aria-expanded={open?.id === i.id}
            data-testid="enf-queue-item"
            data-id={i.id}
            data-status={i.status}
            onClick={() => {
              setNote(null);
              select(open?.id === i.id ? null : i.id);
            }}
          >
            <span>
              <strong>{i.subject.display_name}</strong>
              <small>
                {t(codeKey('trigger', i.trigger))} · {t(i.status === 'open' ? 'm10.mod.open' : 'm10.mod.closed')} · {beijingTime(i.created_at)}
              </small>
            </span>
            <span class="chevron">›</span>
          </button>
        ))}
      </div>
      {open && isId('er', open.id) && (
        <Detail
          key={`${open.id}#${open.gen}`}
          id={open.id}
          onDone={((g) => (m: string) => {
            live.reload();
            if (current.current !== g) return; // the moderator has moved on: never close or report on another item
            setNote(m);
            select(null);
          })(open.gen)}
        />
      )}
    </>
  );
}
