// VI-2E (AUTH-VI-2E; VI_2E_T0.md §4): presentation-only building blocks of 我的, kept separate so VI-4R can
// place them in desktop columns. Nothing here fetches, decides visibility or computes a status: every caller
// passes values that came from the server, and every link points at an existing route.
import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from '../components/Icon.tsx';
import { Mascot } from '../mascot/Mascot.tsx';
import { portraitStyle, withPortrait } from '../photos.ts';

/**
 * The identity header (D-VI-2E-1, D-VI-2E-2): a temporary first-character avatar of the authorized display
 * name (decorative), the name as the page's only name heading, the stored role, age and area lines, and the
 * account status exactly as served. No verification mark is derived here.
 */
export function ProfileHeader({ name, lines, status, note }: { name: string; lines: ComponentChildren[]; status: ComponentChildren; note: string }) {
  return (
    <section class="card vi2e-head" data-testid="vi2e-head">
      <span class={withPortrait('vi2e-avatar', name)} style={portraitStyle(name)} aria-hidden="true" data-testid="vi2e-avatar">
        {[...name][0] ?? ''}
      </span>
      <div class="vi2e-head-text">
        <h2>{name}</h2>
        {lines.map((l, i) => (
          <p class="vi2e-head-line" key={i}>
            {l}
          </p>
        ))}
        <div class="vi2e-head-status">{status}</div>
        <p class="vi2e-head-note">{note}</p>
      </div>
    </section>
  );
}

/** A titled group of entries; `testId` keeps the accepted container ids where they apply. */
export function Section({ title, testId, children, variant }: { title: string; testId: string; children: ComponentChildren; variant?: 'grid' | 'list' }) {
  return (
    <section class={`card vi2e-section${variant === 'grid' ? ' vi2e-grid-section' : ''}`} data-testid={testId}>
      <h2 class="vi2e-section-title">{title}</h2>
      <div class={variant === 'grid' ? 'vi2e-grid' : 'vi2e-list'}>{children}</div>
    </section>
  );
}

/** A shortcut tile (grid groups): icon, title and the existing hint; the whole tile is the link. */
export function ShortcutTile({ href, testId, icon, title, hint }: { href: string; testId: string; icon: IconName; title: string; hint?: string }) {
  return (
    <a class="vi2e-tile" href={href} data-testid={testId}>
      <span class="vi2e-icon" aria-hidden="true">
        <Icon name={icon} size={24} />
      </span>
      <strong>{title}</strong>
      {hint && <small>{hint}</small>}
    </a>
  );
}

/** A menu row (list groups): icon, title, optional hint, chevron. */
export function MenuRow({ href, testId, icon, title, hint }: { href: string; testId: string; icon: IconName; title: string; hint?: string }) {
  return (
    <a class="list-item vi2e-row" href={href} data-testid={testId}>
      <span class="vi2e-icon" aria-hidden="true">
        <Icon name={icon} size={22} />
      </span>
      <span class="vi2e-row-text">
        <strong>{title}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span class="chevron" aria-hidden="true">
        <Icon name="chevron" size={20} />
      </span>
    </a>
  );
}

/**
 * The rewards entry (D-VI-2E-4, option A): a static card with no figures and no request of its own.
 * VI-3B (D-VI-3-8): the decorative slot holds the static relaxed mascot (no loop) when the caller has confirmed an
 * active, unrestricted account; otherwise (restricted, or not yet known) it keeps the line icon.
 */
export function RewardsCard({ title, hint, mascot = false }: { title: string; hint: string; mascot?: boolean }) {
  return (
    <div class="card vi2e-rewards" data-testid="rw-entries">
      <a class="vi2e-rewards-link" href="#/rewards" data-testid="entry-rewards">
        <span class="vi2e-rewards-slot" aria-hidden="true" data-testid="vi2e-mascot-slot" data-mascot={String(mascot)}>
          {mascot ? <Mascot animation="static" size={56} /> : <Icon name="gift" size={32} />}
        </span>
        <span class="vi2e-rewards-text">
          <strong>{title}</strong>
          <small>{hint}</small>
        </span>
        <span class="chevron" aria-hidden="true">
          <Icon name="chevron" size={20} />
        </span>
      </a>
    </div>
  );
}
