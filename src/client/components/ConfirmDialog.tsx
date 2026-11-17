// Destructive-action confirmation: the operator must type the confirmation word.
import { useState } from 'preact/hooks';
import { RESET_CONFIRM_TEXT } from '../../domain/access.ts';
import { canConfirmReset } from '../messages.ts';

type Props = {
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({ pending, error, onCancel, onConfirm }: Props) {
  const [typed, setTyped] = useState('');
  return (
    <div class="dialog-backdrop">
      <div class="card dialog" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <h2 id="reset-title">重置为初始测试数据？</h2>
        <p>所有虚构数据将恢复为 fixture-v1，演示中的修改会被清除，所有模拟身份将退出。此操作不可撤销。</p>
        <label class="field">
          <span>请输入“{RESET_CONFIRM_TEXT}”以确认</span>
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
            取消
          </button>
          <button
            type="button"
            class="btn danger"
            onClick={onConfirm}
            disabled={pending || !canConfirmReset(typed)}
          >
            {pending ? '正在重置…' : '确认重置'}
          </button>
        </div>
      </div>
    </div>
  );
}
