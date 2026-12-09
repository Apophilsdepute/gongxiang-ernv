// VI-3A private review harness: mounts the real runtime component with the app's own stylesheet, driven by the
// e2e spec (window.harness). Not imported by the application; built only by tests/e2e/vi3a-mascot.spec.ts.
import { render } from 'preact';
import '../../src/client/styles.css';
import { Mascot, type MascotProps } from '../../src/client/mascot/Mascot.tsx';

type Item = MascotProps & { spacer?: number; caption?: string };
declare global {
  interface Window {
    harness: { show(items: Item[]): void };
  }
}
const root = document.getElementById('root')!;
window.harness = {
  show(items) {
    render(
      <div class="harness">
        {items.map((p, i) => (
          <figure key={`${i}-${p.animation}-${p.mode ?? 'loop'}-${p.size}`} data-i={i}>
            {p.spacer ? <div style={{ height: `${p.spacer}px` }} /> : null}
            <Mascot {...p} />
            {p.caption ? <figcaption>{p.caption}</figcaption> : null}
          </figure>
        ))}
      </div>,
      root,
    );
  },
};
