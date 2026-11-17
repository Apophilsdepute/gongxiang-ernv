// 我的: the acting persona's profile and editable 个人简介.
import { useEffect, useState } from 'preact/hooks';
import { isValidBio, MAX_BIO_CHARS } from '../../domain/access.ts';
import { api } from '../api.ts';
import type { ScreenProps } from '../session.ts';

type Me = { id: string; display_name: string; age: number; area_label: string; role_label: string; bio: string };

function NoPersona({ operator }: { operator: boolean }) {
  return (
    <div class="card empty">
      <h2>{operator ? '当前无模拟身份' : '当前为访客'}</h2>
      <p>{operator ? '请在演示入口选择一个虚构身份。' : '本演示中的所有人物与数据均为虚构。'}</p>
      <a class={operator ? 'btn' : 'btn secondary'} href="#/demo">
        {operator ? '选择模拟身份' : '演示入口（仅限演示操作员）'}
      </a>
    </div>
  );
}

function Profile({ refreshSession }: ScreenProps) {
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get<Me>('/api/me').then((res) => {
      if (res.status === 200 && res.data) setMe(res.data);
      else void refreshSession();
    });
  }, []);

  async function save() {
    if (pending || !isValidBio(draft)) return;
    setPending(true);
    setError(null);
    const res = await api.patch<{ bio: string }>('/api/me/bio', { bio: draft });
    setPending(false);
    if (res.status === 200 && res.data && me) {
      setMe({ ...me, bio: res.data.bio });
      setEditing(false);
      setSaved(true);
    } else if (res.status === 401) {
      void refreshSession();
    } else {
      setError(res.status === 0 ? '无法连接本地服务' : '保存失败，请检查内容后重试');
    }
  }

  if (!me) return <p class="muted">正在加载…</p>;
  const length = [...draft].length;
  return (
    <>
      <div class="card">
        <h2>{me.display_name}</h2>
        <p>
          {me.role_label} · {me.age} 岁 · {me.area_label}
        </p>
        <p class="muted">虚构人物 · 仅用于课堂演示</p>
      </div>
      <div class="card">
        <h2>个人简介</h2>
        {editing ? (
          <>
            <label class="field">
              <span class="muted">
                {length} / {MAX_BIO_CHARS} 字
              </span>
              <textarea
                value={draft}
                maxLength={MAX_BIO_CHARS * 2}
                onInput={(e) => setDraft(e.currentTarget.value)}
                disabled={pending}
                aria-label="个人简介"
              />
            </label>
            {length > MAX_BIO_CHARS && <p class="error">最多 {MAX_BIO_CHARS} 字</p>}
            {error && <p class="error">{error}</p>}
            <p />
            <div class="btn-row">
              <button type="button" class="btn secondary" onClick={() => setEditing(false)} disabled={pending}>
                取消
              </button>
              <button type="button" class="btn" onClick={save} disabled={pending || !isValidBio(draft)}>
                {pending ? '正在保存…' : '保存'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p class="bio">{me.bio}</p>
            {saved && <p class="muted">已保存</p>}
            <button
              type="button"
              class="btn secondary"
              onClick={() => {
                setDraft(me.bio);
                setSaved(false);
                setEditing(true);
              }}
            >
              编辑简介
            </button>
          </>
        )}
      </div>
    </>
  );
}

export function MeScreen(props: ScreenProps) {
  return props.session.actingPersonaId ? <Profile {...props} /> : <NoPersona operator={props.session.operator} />;
}
