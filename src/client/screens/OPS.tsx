// OPS 演示控制台 (WF_OPS): fixture version, current persona, switch, guarded reset.
import { useEffect, useRef, useState } from 'preact/hooks';
import { RESET_CONFIRM_TEXT } from '../../domain/access.ts';
import { api } from '../api.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { resetErrorMessage } from '../messages.ts';
import { navigate } from '../router.ts';
import type { ScreenProps } from '../session.ts';

type OpsState = {
  fixtureVersion: string;
  resetEpoch: number;
  actingPersonaId: string | null;
  personas: { id: string; display_name: string; role_label: string }[];
};

function NotOperator() {
  return (
    <div class="card">
      <h2>仅限演示操作员</h2>
      <p>此页面只对已登录的演示操作员开放。</p>
      <a class="btn" href="#/demo">
        前往演示入口
      </a>
    </div>
  );
}

function Console({ refreshSession }: ScreenProps) {
  const [state, setState] = useState<OpsState | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false); // blocks a second submission before re-render

  useEffect(() => {
    api.get<OpsState>('/api/ops/state').then((res) => {
      if (res.status === 200 && res.data) setState(res.data);
      else if (res.status === 403) void refreshSession();
    });
  }, []);

  async function confirmReset() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    const intent = await api.post<{ token: string }>('/api/ops/reset-intent');
    const res = intent.data
      ? await api.post('/api/ops/reset', { token: intent.data.token, confirmText: RESET_CONFIRM_TEXT })
      : intent;
    inFlight.current = false;
    setPending(false);
    // On success the reset epoch changes and App resets all client state.
    if (res.status === 200) setDialogOpen(false);
    else {
      setError(resetErrorMessage(res.status));
      if (res.status === 403) void refreshSession();
    }
  }

  async function logout() {
    await api.post('/api/ops/logout');
    await refreshSession();
    navigate('me');
  }

  const acting = state?.personas.find((p) => p.id === state.actingPersonaId);
  return (
    <>
      <div class="card">
        <h2>演示控制台</h2>
        <p class="muted">AUTHORIZED RESET · 仅限开发团队测试环境</p>
      </div>
      <div class="card">
        <div class="row">
          <span>当前数据集版本</span>
          <strong>{state?.fixtureVersion ?? '…'}</strong>
        </div>
        <div class="row">
          <span>当前模拟身份</span>
          <strong>{state ? (acting ? acting.display_name : '无') : '…'}</strong>
        </div>
      </div>
      <a class="btn" href="#/demo">
        切换虚构角色
      </a>
      <div class="card">
        <p>当前数据会正常持久化，服务器重启后仍然保留。</p>
      </div>
      <button type="button" class="btn danger" onClick={() => setDialogOpen(true)}>
        重置为初始测试数据
      </button>
      <p class="muted">重置需要再次确认；仅作用于本机演示数据库</p>
      <button type="button" class="btn secondary" onClick={logout}>
        退出操作员
      </button>
      {dialogOpen && (
        <ConfirmDialog
          pending={pending}
          error={error}
          onCancel={() => {
            setDialogOpen(false);
            setError(null);
          }}
          onConfirm={confirmReset}
        />
      )}
    </>
  );
}

export function OPS(props: ScreenProps) {
  // The server also refuses every /api/ops call from non-operators (403).
  return props.session.operator ? <Console {...props} /> : <NotOperator />;
}
