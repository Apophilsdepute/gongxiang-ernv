// VI-2A (AUTH-VI-2A): the 发布 / Post action sheet. It grants nothing and adds no route: it links only to
// the existing #/compose and #/orders/new screens, which (with the server) re-check everything as before.
// What it offers comes from authoritative information only: the session (guest or acting persona) and
// GET /api/me capabilities. Unavailable choices stay visible with a generic reason that discloses no
// private, verification, restriction or enforcement detail.
// Identity: the capabilities answer is applied only while the identity generation it was requested under
// is current and it names the session's acting persona; the TabBar remounts this sheet (closing it) on
// every identity, session or reset change, and closes it on navigation.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { useI18n } from '../i18n.ts';
import { capture, isCurrent } from '../identity.ts';
import type { SessionInfo } from '../session.ts';
import { Icon } from './Icon.tsx';

type State = { kind: 'guest' } | { kind: 'loading' } | { kind: 'ready'; requester: boolean } | { kind: 'error' };

export function PublishSheet({ session, onClose }: { session: SessionInfo; onClose: (restoreFocus: boolean) => void }) {
  const { t } = useI18n();
  const persona = session.actingPersonaId;
  const [state, setState] = useState<State>(persona ? { kind: 'loading' } : { kind: 'guest' });
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!persona) return;
    let live = true;
    const cap = capture();
    void api.get<{ id?: unknown; capabilities?: { requester?: unknown } }>('/api/me').then((res) => {
      if (!live || !isCurrent(cap)) return; // closed, or another identity: never applied
      if (res.status === 200 && res.data && res.data.id === persona) setState({ kind: 'ready', requester: res.data.capabilities?.requester === true });
      else setState({ kind: 'error' });
    });
    return () => {
      live = false;
    };
  }, [persona]);

  // Focus moves into the sheet; Tab and Shift+Tab stay inside it; Escape closes it.
  // VI-5: focus moves before the first paint (a layout effect), and Escape is handled for the whole document while
  // the sheet is open, so a key pressed before focus arrives (or after a click outside the controls) still closes it.
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      close.current(true);
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, []);
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const option = (o: { id: string; href: string; icon: 'pen' | 'person'; label: string; hint: string; reason: string | null }) =>
    o.reason === null ? (
      <a class="sheet-option" href={o.href} data-testid={o.id} onClick={() => onClose(false)}>
        <Icon name={o.icon} class="sheet-option-icon" />
        <span>
          <strong>{o.label}</strong>
          <small>{o.hint}</small>
        </span>
        <Icon name="chevron" size={20} />
      </a>
    ) : (
      <div class="sheet-option unavailable" aria-disabled="true" data-testid={`${o.id}-unavailable`}>
        <Icon name={o.icon} class="sheet-option-icon" />
        <span>
          <strong>{o.label}</strong>
          <small data-testid={`${o.id}-reason`}>{o.reason}</small>
        </span>
      </div>
    );

  return (
    <div class="dialog-backdrop sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose(true)}>
      <div ref={box} class="card publish-sheet" role="dialog" aria-modal="true" aria-labelledby="publish-sheet-title" data-testid="publish-sheet" data-state={state.kind} onKeyDown={onKeyDown}>
        <div class="publish-sheet-head">
          <h2 id="publish-sheet-title">{t('vi2a.sheet.title')}</h2>
          <button type="button" class="sheet-close" data-autofocus aria-label={t('vi2a.sheet.close')} data-testid="publish-close" onClick={() => onClose(true)}>
            <Icon name="close" />
          </button>
        </div>
        {state.kind === 'loading' && (
          <p class="muted" role="status">
            {t('common.loading')}
          </p>
        )}
        {state.kind === 'error' && (
          <p class="notice" role="status" data-testid="publish-error">
            {t('vi2a.sheet.unavailable')}
          </p>
        )}
        {(state.kind === 'guest' || state.kind === 'ready') && (
          <div class="sheet-options">
            {option({ id: 'publish-post', href: '#/compose', icon: 'pen', label: t('m9.compose'), hint: t('vi2a.sheet.postHint'), reason: state.kind === 'guest' ? t('vi2a.sheet.guest') : null })}
            {option({
              id: 'publish-request',
              href: '#/orders/new',
              icon: 'person',
              label: t('cap.requester'),
              hint: t('vi2a.sheet.requestHint'),
              reason: state.kind === 'guest' ? t('vi2a.sheet.guest') : state.requester ? null : t('vi2a.sheet.noRequester'),
            })}
          </div>
        )}
      </div>
    </div>
  );
}
