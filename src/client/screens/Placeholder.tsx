// Friendly empty state for features that belong to later milestones.
import { type MessageKey, useI18n } from '../i18n.ts';

export function Placeholder({ title, detail, milestone }: { title: MessageKey; detail: MessageKey; milestone: string }) {
  const { t } = useI18n();
  return (
    <section class="card empty">
      <h2>{t(title)}</h2>
      <p>{t(detail)}</p>
      <p class="muted">{t('placeholder.notYet', { milestone })}</p>
    </section>
  );
}
