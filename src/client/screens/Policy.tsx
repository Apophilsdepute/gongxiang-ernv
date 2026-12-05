// M10 Batch 3 (PR-026; M10_PLAN.md §C.8): 平台规则 (#/policy). Static, bilingual, read-only: the booking policy
// (illustrative values only; O-05/O-06 stay open), what reviews show, how restrictions and appeals work, and where
// complaints go (the M07 incident channel). No server call.
import { type MessageKey, useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';

const SECTIONS = ['booking', 'reviews', 'restrictions', 'appeals', 'complaints'] as const;

export function Policy(_: ScreenProps) {
  const { t } = useI18n();
  return (
    <>
      <p class="sim-badge">{t('m10.policy.sim')}</p>
      {SECTIONS.map((s) => (
        <div class="card" key={s} data-testid="policy-section" data-section={s}>
          <h2>{t(`m10.policy.${s}.title` as MessageKey)}</h2>
          <p>{t(`m10.policy.${s}.body` as MessageKey)}</p>
        </div>
      ))}
      <p class="muted">{t('m10.policy.illustrative')}</p>
    </>
  );
}

/** The small "platform rules" link used on the order, negotiation and booking-chat screens. */
export function PolicyLink() {
  const { t } = useI18n();
  return (
    <a class="m10-policy-link" href="#/policy" data-testid="policy-link">
      {t('m10.policy.link')}
    </a>
  );
}
