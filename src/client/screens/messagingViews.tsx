// VI-2C (AUTH-VI-2C): presentational pieces of messaging and the notification centre, shared by the list
// and the thread so a later split pane (VI-4R) can place them side by side. Presentation only: no reads, no
// writes, no identity logic (those stay in messaging.ts, identity.ts and the screens). Every name shown comes
// from a projection the viewer is already authorized to read; booking threads never get a personal initial.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Icon, type IconName } from '../components/Icon.tsx';
import { useI18n } from '../i18n.ts';
import { beijingDate } from '../m10.ts';
import { portraitStyle, withPortrait } from '../photos.ts';

/**
 * A synchronous in-flight guard for one control (VI-MICRO-1 B): a second activation while the first request is
 * pending is ignored before any request is made (the ref is checked and set in the same tick as the click).
 */
export function useInFlight() {
  const flight = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(task: () => Promise<unknown>) {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}

/**
 * AUTH-VI-2B-FIX-1, reused (the accepted behaviour): a control that receives KEYBOARD focus (:focus-visible) is
 * scrolled fully inside its horizontally scrolling row, inside the row's padding; only the row scrolls; nothing
 * is selected; pointer and touch focus are left alone; instant under reduced motion.
 */
export function revealFocused(e: FocusEvent) {
  const el = e.currentTarget as HTMLElement;
  const row = el.parentElement;
  if (!row || !el.matches(':focus-visible')) return;
  const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
  const a = el.getBoundingClientRect();
  const q = row.getBoundingClientRect();
  let delta = 0;
  if (a.left < q.left + pad || a.width > q.width - 2 * pad) delta = a.left - (q.left + pad);
  else if (a.right > q.right - pad) delta = a.right - (q.right - pad);
  if (delta === 0) return;
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.scrollTo({ left: row.scrollLeft + delta, behavior: reduce ? 'auto' : 'smooth' });
}

/** One line of pill segments that scrolls horizontally instead of breaking words (the VI-2B chip row). */
export function PillRow({ label, children, testId }: { label: string; children: ComponentChildren; testId?: string }) {
  return (
    <div class="chip-row seg-pills" role="group" aria-label={label} data-testid={testId}>
      {children}
    </div>
  );
}

/** A first-character avatar from an authorized display name, or a neutral icon (booking threads, notices). */
export function ThreadAvatar({ name, icon }: { name?: string | null; icon?: IconName }) {
  return (
    <span class={icon ? 'm9-avatar msg-avatar is-icon' : withPortrait('m9-avatar msg-avatar', name)} style={icon ? undefined : portraitStyle(name)} aria-hidden="true">
      {icon ? <Icon name={icon} size={22} /> : ([...(name ?? '')][0] ?? '')}
    </span>
  );
}

/** A server unread count as a pill (99+ above 99), with the full localized count for assistive technology. */
export function UnreadPill({ n, label, testId }: { n: number; label: string; testId?: string }) {
  return (
    <span class="unread-pill" data-testid={testId}>
      <span aria-hidden="true">{n > 99 ? '99+' : n}</span>
      <span class="visually-hidden">{label}</span>
    </span>
  );
}

/** An empty state: an icon and the accepted text. */
export function EmptyState({ icon, text, testId }: { icon: IconName; text: string; testId?: string }) {
  return (
    <div class="card empty msg-empty" data-testid={testId}>
      <span class="empty-icon">
        <Icon name={icon} size={32} />
      </span>
      <p>{text}</p>
    </div>
  );
}

/** A busy marker for a pending request: a spinner (static under reduced motion) and the text for screen readers. */
export function Busy() {
  const { t } = useI18n();
  return (
    <>
      <span class="spinner" aria-hidden="true" />
      <span class="visually-hidden">{t('vi2c.busy')}</span>
    </>
  );
}

/** The Beijing calendar date of a timestamp (the convention of beijingTime: UTC+8). */
export const dayOf = (iso: string) => (Number.isFinite(Date.parse(iso)) ? beijingDate(iso) : '');
/** The Beijing hour and minute of a timestamp, from the same convention. */
export const clockOf = (iso: string) => (Number.isFinite(Date.parse(iso)) ? new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(11, 16) : '—');

/** A day separator in a thread, derived from the messages' own timestamps (O5). */
export function DaySeparator({ date }: { date: string }) {
  const { t } = useI18n();
  return (
    <li class="msg-day" data-testid="msg-day">
      <span>{t('vi2c.day', { date })}</span>
    </li>
  );
}

/** An inbox row: avatar, title, kind and read-only reason; the unread pill on the right. No preview, no time (§C.1). */
export function InboxRow(props: { href: string; title: string; booking: boolean; kindLabel: string; unread: number; unreadLabel: string; readOnly: string | null; attrs: Record<string, string> }) {
  return (
    <a class="list-item chat-row" href={props.href} {...props.attrs}>
      <ThreadAvatar name={props.title} icon={props.booking ? 'calendar' : undefined} />
      <span class="chat-main">
        <strong>{props.title}</strong>
        <small>{props.kindLabel}</small>
        {props.readOnly && <small class="muted">{props.readOnly}</small>}
      </span>
      {props.unread > 0 && <UnreadPill n={props.unread} label={props.unreadLabel} testId="chat-unread" />}
      <span class="chevron" aria-hidden="true">
        <Icon name="chevron" size={20} />
      </span>
    </a>
  );
}

/** A person row (requests, members, blocked): avatar, name, an optional status line, and trailing content. */
export function PersonRow({ name, status, children, href, testId }: { name: string; status?: ComponentChildren; children?: ComponentChildren; href?: string; testId: string }) {
  const body = (
    <>
      <ThreadAvatar name={name} />
      <span class="chat-main">
        <strong>{name}</strong>
        {status}
      </span>
      {children}
    </>
  );
  return href ? (
    <a class="list-item chat-row" href={href} data-testid={testId}>
      {body}
      <span class="chevron" aria-hidden="true">
        <Icon name="chevron" size={20} />
      </span>
    </a>
  ) : (
    <div class="list-item chat-row" data-testid={testId}>
      {body}
    </div>
  );
}

/** A thread header: avatar outside the title heading (the heading carries the title text only). */
export function ThreadHeader({ title, booking, kindLabel, roles }: { title: string; booking: boolean; kindLabel: string; roles?: string | null }) {
  return (
    <div class="card thread-head">
      <ThreadAvatar name={title} icon={booking ? 'calendar' : undefined} />
      <div class="thread-head-text">
        <h2 data-testid="conv-title">{title}</h2>
        <small class="muted">{kindLabel}</small>
        {roles && (
          <p class="muted" data-testid="conv-members">
            {roles}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * A message: theirs on the left, mine on the right; plain text only (a text node). `meta` sits inside the bubble
 * (the time, the existing social read mark, the outbox state); `actions` sit below it (举报, 重试), as separate
 * 48 px targets.
 */
export function Bubble(props: { mine: boolean; seq?: number; sender: string; body: string; meta: ComponentChildren; actions?: ComponentChildren; outbox?: { state: string; outcome: string } }) {
  const cls = `msg${props.mine ? ' mine' : ''}${props.outbox ? ' outbox' : ''}`;
  const attrs = props.outbox ? { 'data-testid': 'outbox-item', 'data-state': props.outbox.state, 'data-outcome': props.outbox.outcome } : { 'data-testid': 'msg', 'data-seq': props.seq };
  return (
    <li class={cls} {...attrs}>
      <div class="msg-bubble">
        {props.sender && <small class="msg-sender">{props.sender}</small>}
        <p class="msg-body" data-testid={props.outbox ? undefined : 'msg-body'}>
          {props.body}
        </p>
        <small class="msg-meta">{props.meta}</small>
      </div>
      {props.actions && <div class="msg-actions">{props.actions}</div>}
    </li>
  );
}
