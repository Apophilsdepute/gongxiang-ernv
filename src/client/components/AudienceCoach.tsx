// AUTH-AUDIENCE-MVP: the short, skippable tutorial after joining. Four coach cards over the REAL app (no
// simulation): each names a tab, 试一试 opens it, 下一步 moves on, 跳过 is always visible. Progress lives in this
// component's state only (no localStorage, sessionStorage or other browser storage): a reload simply skips it.
import { useState } from 'preact/hooks';
import { type MessageKey, useI18n } from '../i18n.ts';
import { Mascot } from '../mascot/Mascot.tsx';
import { navigate, type Route } from '../router.ts';

const CARDS: { route: Route; key: 'c1' | 'c2' | 'c3' | 'c4' }[] = [
  { route: 'community', key: 'c1' },
  { route: 'discover', key: 'c2' },
  { route: 'messages', key: 'c3' },
  { route: 'me', key: 'c4' },
];

export function AudienceCoach({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const card = CARDS[step]!;
  const last = step === CARDS.length - 1;
  const go = (n: number) => {
    setStep(n);
    navigate(CARDS[n]!.route);
  };
  return (
    <aside class="aud-coach" data-testid="aud-coach" data-step={step + 1} aria-label={t(`aud.coach.${card.key}.title` as MessageKey)}>
      <div class="aud-coach-head">
        <span class="muted">{t('aud.coach.step', { n: step + 1, total: CARDS.length })}</span>
        <button type="button" class="aud-coach-skip" data-testid="aud-coach-skip" onClick={onClose}>
          {t('aud.coach.skip')}
        </button>
      </div>
      <div class="aud-coach-body">
        {last && <Mascot animation="celebrate" mode="once" size={72} class="aud-coach-mascot" />}
        <div>
          <h2>{t(`aud.coach.${card.key}.title` as MessageKey)}</h2>
          <p>{t(`aud.coach.${card.key}.body` as MessageKey)}</p>
          {last && <p>{t('aud.coach.c4.done')}</p>}
        </div>
      </div>
      <div class="aud-coach-actions">
        <button type="button" class="btn secondary" data-testid="aud-coach-try" onClick={() => navigate(card.route)}>
          {t('aud.coach.try')}
        </button>
        {last ? (
          <button type="button" class="btn" data-testid="aud-coach-done" onClick={onClose}>
            {t('aud.coach.done')}
          </button>
        ) : (
          <button type="button" class="btn" data-testid="aud-coach-next" onClick={() => go(step + 1)}>
            {t('aud.coach.next')}
          </button>
        )}
      </div>
    </aside>
  );
}
