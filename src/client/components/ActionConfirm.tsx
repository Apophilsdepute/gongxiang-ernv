// Ordinary confirmation for a single action (close a request, approve or reject a case).
// Deliberately separate from ConfirmDialog, which is the destructive OPS reset with its
// typed confirmation word and must keep behaving exactly as before.
import type { ComponentChildren } from 'preact';
import { useI18n } from '../i18n.ts';

type Props = {
  title: string;
  children?: ComponentChildren;
  confirmLabel: string;
  danger?: boolean;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ActionConfirm({ title, children, confirmLabel, danger, pending, error, onCancel, onConfirm }: Props) {
  const { t } = useI18n();
  return (
    <div class="dialog-backdrop">
      <div class="card dialog" role="dialog" aria-modal="true" aria-labelledby="action-confirm-title">
        <h2 id="action-confirm-title">{title}</h2>
        {children}
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        <div class="btn-row">
          <button type="button" class="btn secondary" onClick={onCancel} disabled={pending}>
            {t('confirm.cancel')}
          </button>
          <button type="button" class={danger ? 'btn danger' : 'btn'} onClick={onConfirm} disabled={pending}>
            {pending ? t('confirm.pending') : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
