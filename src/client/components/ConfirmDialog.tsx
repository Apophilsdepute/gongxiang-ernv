// Destructive-action confirmation: the operator must type the confirmation word
// of the current interface language (重置 / RESET).
import { useState } from 'preact/hooks';
import { RESET_CONFIRM_WORDS } from '../../domain/access.ts';
import { useI18n } from '../i18n.ts';
import { canConfirmReset } from '../messages.ts';

type Props = {
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({ pending, error, onCancel, onConfirm }: Props) {
  const { t, locale } = useI18n();
  const [typed, setTyped] = useState('');
  return (
    <div class="dialog-backdrop">
      <div class="card dialog" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <h2 id="reset-title">{t('reset.title')}</h2>
        <p>{t('reset.body')}</p>
        <label class="field">
          <span>{t('reset.typePrompt', { word: RESET_CONFIRM_WORDS[locale] })}</span>
          <input
            value={typed}
            onInput={(e) => setTyped(e.currentTarget.value)}
            disabled={pending}
            autoComplete="off"
          />
        </label>
        {error && <p class="error">{error}</p>}
        <div class="btn-row">
          <button type="button" class="btn secondary" onClick={onCancel} disabled={pending}>
            {t('reset.cancel')}
          </button>
          <button
            type="button"
            class="btn danger"
            onClick={onConfirm}
            disabled={pending || !canConfirmReset(typed, locale)}
          >
            {pending ? t('reset.pending') : t('reset.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
