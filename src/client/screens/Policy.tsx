// M10 Batch 3 (PR-026; M10_PLAN.md §C.8): 平台规则 (#/policy). Static, bilingual, read-only: the booking policy
// (illustrative values only; O-05/O-06 stay open), what reviews show, how restrictions and appeals work, and where
// complaints go (the M07 incident channel). No server call.
import { type MessageKey, useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';
import { Icon, type IconName } from '../components/Icon.tsx';

const SECTIONS = ['booking', 'reviews', 'restrictions', 'appeals', 'complaints'] as const;
/** VI-2E: a decorative line icon per section (the heading carries the meaning). */
const SECTION_ICON: Record<(typeof SECTIONS)[number], IconName> = { booking: 'calendar', reviews: 'comment', restrictions: 'shield', appeals: 'flag', complaints: 'inbox' };

export function Policy(_: ScreenProps) {
  const { t } = useI18n();
  return (
    <>
      <p class="sim-badge">{t('m10.policy.sim')}</p>
      {SECTIONS.map((s) => (
        <div class="card" key={s} data-testid="policy-section" data-section={s}>
          <h2 class="vi2e-card-title">
            <span class="vi2e-icon" aria-hidden="true">
              <Icon name={SECTION_ICON[s]} size={22} />
            </span>
            {t(`m10.policy.${s}.title` as MessageKey)}
          </h2>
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
