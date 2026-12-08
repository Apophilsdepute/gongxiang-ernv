// F02 家属代办 (WF_F02, minimal): one care recipient as the server allows this persona to
// see it. Refreshes while open (useLive), so a revoked or restricted manager loses the
// details within seconds even on a screen that was already open. A 404 is shown as
// "no access" without saying whether the recipient exists.
import { useEffect } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { authLabelKey, relationKey } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { Icon } from '../components/Icon.tsx';
import { Fact } from './orderViews.tsx';

type RecipientDetail = {
  id: string;
  display_name: string;
  has_account: boolean;
  approx_area: string;
  relation: string;
  can_act: boolean;
  manager_display_name: string | null;
  authorization_label: string;
};

function Denied() {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid="family-denied">
      <h2>{t('family.denied.title')}</h2>
      <p>{t('family.denied.body')}</p>
      <a class="btn secondary" href="#/me">
        {t('family.back')}
      </a>
    </div>
  );
}

export function Family({ recipientId, refreshSession }: ScreenProps & { recipientId: string }) {
  const { t } = useI18n();
  // An empty or malformed id is never sent; it is simply "no access".
  const live = useLive<RecipientDetail>(`/api/recipients/${recipientId || '-'}`);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 404 || live.status === 401) return <Denied />;
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;

  const r = live.data;
  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      {/* VI-2E: the same served fields as facts (icon, label, value); nothing added or derived. */}
      <div class="card" data-testid="family-detail">
        <div class="vi2d-head">
          <span class="vi2e-avatar small" aria-hidden="true">
            {[...r.display_name][0] ?? ''}
          </span>
          <span class="vi2d-head-text">
            <h2>{r.display_name}</h2>
            <span class="vi2d-head-meta">
              <span class="sim-badge">{t('sim.badge')}</span>
            </span>
          </span>
        </div>
        <div class="vi2d-facts" role="group" aria-label={t('vi2e.family.facts')}>
          <Fact icon="person" label={t('family.recipient')}>
            {r.display_name} ({t(r.has_account ? 'rcp.hasAccount' : 'rcp.noAccount')})
          </Fact>
          <Fact icon="people" label={t('family.manager')}>
            {r.manager_display_name ?? t('ops.none')}
          </Fact>
          <Fact icon="pin" label={t('family.area')}>
            {r.approx_area}
          </Fact>
        </div>
        <p class="muted">{t(relationKey(r.relation))}</p>
      </div>
      <div class="card vi2e-auth">
        <h2 class="vi2e-card-title">
          <span class="vi2e-icon" aria-hidden="true">
            <Icon name="shield" size={22} />
          </span>
          {t('family.auth')}
        </h2>
        <p data-testid="auth-label">{t(authLabelKey(r.authorization_label))}</p>
        <p>{t(r.can_act ? 'rcp.canAct' : 'rcp.cannotAct')}</p>
      </div>
      <p class="muted">{t('family.distinct')}</p>
    </>
  );
}
