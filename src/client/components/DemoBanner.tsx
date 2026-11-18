// Shown on every screen (PR-038–PR-043; screen map §1.1).
import { useI18n } from '../i18n.ts';

export function DemoBanner() {
  const { t } = useI18n();
  return (
    <div class="demo-banner" role="note" aria-label={t('banner.aria')}>
      {t('banner.text')}
    </div>
  );
}
