// M05 Batch 3 (T5): 我的协商 (#/negotiations, B3-D1). The caller's own proposals only (the
// server returns nothing else), grouped into live and closed; each opens #/proposal/<id>.
import { useEffect } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { groupProposals, type ProposalList } from '../negotiation.ts';
import type { ScreenProps } from '../session.ts';
import { ProposalCard } from './negotiationViews.tsx';

export function Negotiations({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const live = useLive<ProposalList>('/api/proposals');
  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 401) return <p class="muted">{t('orders.noPersona')}</p>;
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const { live: open, closed } = groupProposals(live.data.items);
  return (
    <>
      {live.failing && (
        <p class="error" role="status" data-testid="neg-list-offline">
          {t('error.offline')}
        </p>
      )}
      <p class="sim-badge">{t('neg.sim')}</p>
      {open.length === 0 && closed.length === 0 && (
        <div class="card empty" data-testid="neg-list-empty">
          <p>{t('neg.list.empty')}</p>
        </div>
      )}
      {open.length > 0 && (
        <div class="card" data-testid="neg-list-live">
          <h2>{t('neg.list.live')}</h2>
          {open.map((p) => (
            <ProposalCard key={p.proposal_id} p={p} />
          ))}
        </div>
      )}
      {closed.length > 0 && (
        <div class="card" data-testid="neg-list-closed">
          <h2>{t('neg.list.closed')}</h2>
          {closed.map((p) => (
            <ProposalCard key={p.proposal_id} p={p} />
          ))}
        </div>
      )}
    </>
  );
}
