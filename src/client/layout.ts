// VI-4R: one responsive layout signal. Business logic never branches on it; only the shell's arrangement does
// (the messaging split pane shows the existing inbox beside the open conversation). The CSS breakpoints match.
import { useEffect, useState } from 'preact/hooks';

export const WIDE_QUERY = '(min-width: 1024px)';

const query = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY) : null);

/** True at desktop widths (the sidebar layout). Follows window resizes and orientation changes. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const mq = query();
    if (!mq) return;
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}
