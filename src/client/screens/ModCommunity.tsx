// M09 Batch 3 (M09_PLAN.md §H, §C.3): 社区内容审核 (#/mod-community). The moderator queue (held content and open
// reports; conflicted items are already left out by the server), the exact evidence projection (body, the last
// visible revision of a held edit, parent excerpts, rule ids, report-category counts, per-asset authorization
// state, the author's role label, prior decisions — never reporter or author identities), and decisions
// (approve / remove with a reason / keep / restore). Approving or keeping protected content requires the
// moderator to affirm a false positive; the server re-checks live screening, live media authorization and
// the version inside the decision transaction. Evidence images load through `?mod=` under the live check.
import { useRef, useState } from 'preact/hooks';
import { MOD_ACTIONS, PROTECTED_REPORT_CATEGORIES, REMOVE_REASONS } from '../../domain/community.ts';
import { PROTECTED_RULE_IDS } from '../../domain/community-screening.ts';
import { errCode, type Evidence, m9ErrorKey, type Page, type QueueItem, useM9Live } from '../community.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { mutate } from '../messaging.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Loading, MediaView, modeOf, reasonKey } from './Community.tsx';

/** The acknowledgement codes a false-positive finding covers: every protected rule id and report category present. */
export function ackCodesFor(e: Pick<Evidence, 'rule_ids' | 'report_categories'>): string[] {
  const rules = [...new Set([...e.rule_ids.stored, ...e.rule_ids.live])].filter((r) => PROTECTED_RULE_IDS.includes(r));
  const cats = Object.keys(e.report_categories).filter((c) => (PROTECTED_REPORT_CATEGORIES as readonly string[]).includes(c));
  return [...rules, ...cats];
}

const catKey = (c: string) => `m9.cat.${c}` as MessageKey;

function EvidenceView({ item, onStart, onDone }: { item: QueueItem; onStart: () => void; onDone: (note: string) => void }) {
  const { t } = useI18n();
  const live = useM9Live<{ viewer: string; item: Evidence }>(`/api/mod/community/${item.kind}/${item.id}`, 'member');
  const [action, setAction] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [finding, setFinding] = useState(false);
  const [pending, setPending] = useState(false);
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const e = live.data.item;
  const ack = ackCodesFor(e);
  const needsFinding = ack.length > 0 && action !== 'remove' && action !== '';
  async function decide() {
    if (!action || pending || (action === 'remove' && !reason) || (needsFinding && !finding)) return;
    setPending(true);
    onStart(); // a new decision clears any earlier decision's feedback
    const body: Record<string, unknown> = { expected_version: e.version, action };
    if (action === 'remove') body.reason_code = reason;
    if (needsFinding) {
      body.finding = 'false_positive';
      body.ack_codes = ack;
    }
    const r = await mutate(`/api/mod/community/${e.kind}/${e.id}/decide`, body);
    setPending(false);
    if (r.kind === 'unavailable') return onDone(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200) onDone(t('m9.mod.decided'));
    else {
      onDone(t(m9ErrorKey(r.status, errCode(r.data))));
      live.reload();
    }
  }
  const modCtx = `${e.kind}:${e.id}`;
  return (
    <div class="card" data-testid="mod-evidence" data-kind={e.kind} data-id={e.id} data-status={e.status}>
      <p>
        <span class="badge">{t(e.kind === 'post' ? 'm9.mod.post' : 'm9.mod.comment')}</span>{' '}
        <span class="badge warn" data-testid="evidence-status">
          {t(e.status === 'held_review' ? 'm9.status.held' : e.status === 'removed' ? 'm9.status.removed' : 'm9.status.visible')}
        </span>
        {e.withdrawn && <span class="badge warn"> {t('m9.status.withdrawn')}</span>} <small class="muted">{t('m9.mod.role', { role: e.author_role })}</small>
      </p>
      <p class="m9-text" data-testid="evidence-body">
        {e.body}
      </p>
      {e.last_visible_body !== null && (
        <p class="muted m9-text" data-testid="evidence-last-visible">
          {t('m9.mod.lastVisible')}
          {e.last_visible_body}
        </p>
      )}
      {e.parent_post_excerpt !== null && (
        <p class="muted m9-text">
          {t('m9.mod.parentPost')}
          {e.parent_post_excerpt}
        </p>
      )}
      {e.parent_comment_excerpt !== null && (
        <p class="muted m9-text">
          {t('m9.mod.parentComment')}
          {e.parent_comment_excerpt}
        </p>
      )}
      {e.media.length > 0 && (
        <div class="m9-media-row" data-testid="evidence-media">
          {e.media.map((m) => (
            <div key={m.asset_id} data-testid="evidence-asset" data-auth={m.authorization} data-servable={String(m.servable)}>
              {m.servable ? <MediaView m={{ asset_id: m.asset_id, kind: m.kind === 'video' ? 'video' : 'photo', title: m.title ?? { zh: t('m9.media.synthetic'), en: t('m9.media.synthetic') } }} ctx={{ mod: modCtx }} /> : <p class="muted">{t('m9.media.withdrawn')}</p>}
              <small class="muted">
                {m.depicts_fictional_recipient ? t('m9.mod.depicts') : t('m9.mod.noSubject')} · {t(m.authorization === 'active' ? 'm9.auth.active' : m.authorization === 'revoked' ? 'm9.auth.revoked' : 'm9.mod.authNone')}
              </small>
            </div>
          ))}
        </div>
      )}
      <p class="muted" data-testid="evidence-rules">
        {t('m9.mod.rules')}
        {[...new Set([...e.rule_ids.stored, ...e.rule_ids.live])].join(', ') || '—'}
      </p>
      <p class="muted" data-testid="evidence-reports">
        {t('m9.mod.reports')}
        {Object.entries(e.report_categories)
          .map(([c, n]) => `${t(catKey(c))} × ${n}`)
          .join('; ') || '—'}
      </p>
      {e.decisions.length > 0 && (
        <ul class="muted" data-testid="evidence-decisions">
          {e.decisions.map((d, i) => (
            <li key={i}>
              {beijingTime(d.at)} · {t(`m9.mod.action.${d.action}` as MessageKey)}
              {d.reason_code ? ` · ${t(reasonKey(d.reason_code))}` : ''}
            </li>
          ))}
        </ul>
      )}
      <label class="field">
        <span>{t('m9.mod.action')}</span>
        <select data-testid="mod-action" value={action} onChange={(ev) => setAction(ev.currentTarget.value)}>
          <option value="">{t('m9.report.choose')}</option>
          {MOD_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {t(`m9.mod.action.${a}` as MessageKey)}
            </option>
          ))}
        </select>
      </label>
      {action === 'remove' && (
        <label class="field">
          <span>{t('m9.mod.reason')}</span>
          <select data-testid="mod-reason" value={reason} onChange={(ev) => setReason(ev.currentTarget.value)}>
            <option value="">{t('m9.report.choose')}</option>
            {REMOVE_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(reasonKey(r))}
              </option>
            ))}
          </select>
        </label>
      )}
      {needsFinding && (
        <label class="m9-check" data-testid="mod-finding-label">
          <input type="checkbox" data-testid="mod-finding" checked={finding} onChange={() => setFinding((f) => !f)} /> {t('m9.mod.finding')}
        </label>
      )}
      <button type="button" class="btn" data-testid="mod-decide" disabled={pending || !action || (action === 'remove' && !reason) || (needsFinding && !finding)} onClick={() => void decide()}>
        {t('m9.mod.decide')}
      </button>
    </div>
  );
}

export function ModCommunity({ session }: ScreenProps) {
  const { t } = useI18n();
  const member = modeOf(session) === 'member';
  const live = useM9Live<Page<QueueItem>>(member ? '/api/mod/community' : null, 'member');
  // Each selection is a distinct instance (A → B → A included): a decision completes only against the
  // instance it was started from, so a late answer never closes or overwrites a newer selection.
  const [open, setOpen] = useState<{ item: QueueItem; gen: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const selectionGen = useRef(0);
  const select = (q: QueueItem) => {
    setNote(null);
    setOpen({ item: q, gen: ++selectionGen.current });
  };
  if (!member) return <Loading status={401} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const items = live.data.items;
  return (
    <>
      <p class="sim-badge">{t('m9.label')}</p>
      {note && (
        <p class="notice" role="status" data-testid="mod-note">
          {note}
        </p>
      )}
      {items.length === 0 ? (
        <div class="card empty" data-testid="mod-queue-empty">
          <p>{t('m9.mod.empty')}</p>
        </div>
      ) : (
        <div class="card" data-testid="mod-queue">
          {items.map((q) => (
            <button type="button" class="list-item m9-queue-item" key={`${q.kind}:${q.id}`} data-testid="queue-item" data-kind={q.kind} data-id={q.id} aria-pressed={open?.item.kind === q.kind && open.item.id === q.id} onClick={() => select(q)}>
              <span>
                <strong>
                  {t(q.kind === 'post' ? 'm9.mod.post' : 'm9.mod.comment')}
                  {q.priority ? ` · ${t('m9.mod.priority')}` : ''}
                </strong>
                <small>
                  {q.held ? t('m9.status.held') : ''}
                  {Object.entries(q.report_categories)
                    .map(([c, n]) => ` ${t(catKey(c))} × ${n}`)
                    .join('')}
                </small>
                <small class="muted">{beijingTime(q.since)}</small>
              </span>
              <span class="chevron">›</span>
            </button>
          ))}
        </div>
      )}
      {open && (
        <EvidenceView
          key={open.gen}
          item={open.item}
          onStart={() => selectionGen.current === open.gen && setNote(null)}
          onDone={(n) => {
            const gen = open.gen;
            if (selectionGen.current === gen) setNote(n);
            setOpen((cur) => (cur?.gen === gen ? null : cur));
            live.reload();
          }}
        />
      )}
    </>
  );
}
