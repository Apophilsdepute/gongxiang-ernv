// D00 演示入口 (WF_D00): operator login, then choose a fictional persona.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { loginErrorMessage } from '../messages.ts';
import { navigate } from '../router.ts';
import type { ScreenProps } from '../session.ts';

type PersonaItem = { id: string; display_name: string; role_label: string; switchable: boolean };

function LoginForm({ refreshSession }: Pick<ScreenProps, 'refreshSession'>) {
  const [passcode, setPasscode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: Event) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const res = await api.post('/api/ops/login', { passcode });
    setPending(false);
    setPasscode('');
    if (res.status === 200) await refreshSession();
    else setError(loginErrorMessage(res.status));
  }

  return (
    <form class="card" onSubmit={submit}>
      <h2>操作员登录</h2>
      <label class="field">
        <span>操作员口令</span>
        <input
          type="password"
          value={passcode}
          onInput={(e) => setPasscode(e.currentTarget.value)}
          autoComplete="current-password"
          required
        />
      </label>
      {error && <p class="error">{error}</p>}
      <p />
      <button type="submit" class="btn" disabled={pending || passcode.length === 0}>
        {pending ? '正在登录…' : '登录'}
      </button>
    </form>
  );
}

function PersonaPicker({ session, refreshSession }: ScreenProps) {
  const [personas, setPersonas] = useState<PersonaItem[] | null>(null);
  const [selected, setSelected] = useState<string | null>(session.actingPersonaId);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api.get<{ personas: PersonaItem[] }>('/api/ops/state').then((res) => {
      if (res.status === 200 && res.data) setPersonas(res.data.personas);
      else if (res.status === 403) void refreshSession();
      else setError('无法加载虚构身份列表');
    });
  }, []);

  async function enter() {
    if (!selected || pending) return;
    setPending(true);
    const res = await api.post('/api/ops/switch', { personaId: selected });
    setPending(false);
    if (res.status === 200) {
      await refreshSession();
      navigate('me');
    } else if (res.status === 403) {
      await refreshSession();
    } else {
      setError('无法切换到该身份');
    }
  }

  return (
    <>
      <h2 class="section-title">选择模拟身份</h2>
      {personas === null && !error && <p class="muted">正在加载…</p>}
      {personas && (
        <ul class="persona-list">
          {personas.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                class={selected === p.id ? 'persona selected' : 'persona'}
                disabled={!p.switchable}
                aria-pressed={selected === p.id}
                onClick={() => setSelected(p.id)}
              >
                {p.display_name} | {p.role_label}
                {!p.switchable && <small>无账号 · 不可切换（由家属代办）</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p class="error">{error}</p>}
      <p class="muted">切换身份仅限隔离演示环境</p>
      <button type="button" class="btn" disabled={!selected || pending} onClick={enter}>
        {pending ? '正在进入…' : '进入模拟场景'}
      </button>
      <a class="btn secondary" href="#/ops">
        演示控制台
      </a>
    </>
  );
}

export function D00(props: ScreenProps) {
  return (
    <>
      <div class="card">
        <h2>演示入口</h2>
        <p class="muted">DEMO OPERATOR ONLY · 演示环境 · 所有用户均为虚构</p>
      </div>
      {props.session.operator ? <PersonaPicker {...props} /> : <LoginForm refreshSession={props.refreshSession} />}
    </>
  );
}
