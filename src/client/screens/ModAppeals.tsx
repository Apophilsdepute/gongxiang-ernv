// M10 Batch 3 (PR-024/025; M10_PLAN.md §C.6, §Q.6): 申诉审核 (#/mod-appeals), moderators only.
// - The queue leaves out appeals the moderator is conflicted on (the appealed decision's moderator and everyone
//   involved). Each item shows the appellant's statement and the decision's category facts — no identities.
// - Upheld keeps the decision; reversed restores only after the server's revalidation (a newer valid removal is
//   never overridden: the outcome is then "reversed, restore blocked").
import { useState } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { codeKey, errOf, m10ErrorKey, type ModAppeal, useM10, write } from '../m10.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { decisionReason } from './Appeal.tsx';
import { Loading } from './Community.tsx';

function Item({ a, onDone }: { a: ModAppeal; onDone: (msg: string) => void }) {
  const { t } = useI18n();
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function decide(decision: 'upheld' | 'reversed') {
    if (pending) return;
    setPending(true);
    setMsg(null);
    const r = await write('POST', `/api/mod/appeals/${a.id}/decide`, { expected_version: a.version, decision });
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status === 200) return onDone(t('m10.mod.decided'));
    setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
  }
  const reason = decisionReason(t, a.target_kind, a.target.reason_code ?? null);
  return (
    <div class="card" data-testid="map-item" data-id={a.id} data-kind={a.target_kind}>
      <p>
        <span class="badge">{t(codeKey('target', a.target_kind))}</span> <small class="muted">{beijingTime(a.created_at)}</small>
      </p>
      <p class="muted" data-testid="map-target">
        {a.target.kind ? `${t(codeKey('kind', a.target.kind))} · ` : ''}
        {a.target.target ? `${t(codeKey('content', a.target.target))} · ` : ''}
        {reason || '—'}
      </p>
      {a.target.text && <p class="m9-text">{a.target.text}</p>}
      <p class="m9-text" data-testid="map-statement">
        {t('m10.mod.statement')}
        {a.statement}
      </p>
      {msg && (
        <p class="error" role="alert" data-testid="map-error">
          {msg}
        </p>
      )}
      <div class="btn-row">
        <button type="button" class="btn secondary" disabled={pending} data-testid="map-uphold" onClick={() => void decide('upheld')}>
          {t('m10.mod.uphold')}
        </button>
        <button type="button" class="btn" disabled={pending} data-testid="map-reverse" onClick={() => void decide('reversed')}>
          {t('m10.mod.reverse')}
        </button>
      </div>
    </div>
  );
}

export function ModAppeals(_: ScreenProps) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; items: ModAppeal[] }>('/api/mod/appeals');
  const [note, setNote] = useState<string | null>(null);
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const items = live.data.items;
  return (
    <>
      {note && (
        <p class="notice" role="status" data-testid="map-note">
          {note}
        </p>
      )}
      {items.length === 0 && (
        <div class="card">
          <p class="muted" data-testid="map-empty">
            {t('m10.mod.empty')}
          </p>
        </div>
      )}
      {items.map((a) => (
        <Item
          key={`${a.id}-${a.version}`}
          a={a}
          onDone={(m) => {
            setNote(m);
            live.reload();
          }}
        />
      ))}
    </>
  );
}
