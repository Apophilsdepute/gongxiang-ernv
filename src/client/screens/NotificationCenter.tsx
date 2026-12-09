// M09 Batch 3 (M09_PLAN.md §F, §F.3; OD-M9-30…33): 消息 → 通知 (#/notifications). Categories: 社交 (social
// notices), 服务 (the M07 service notices with read state), 消息 (M08 counts only, linking to the
// conversations; never per-message items) and 奖励 (RW-B2: a link to the rewards notices; the chip stays disabled). Items come from the server's single
// live projection; opening an item marks it read; "mark all read" covers the items up to the newest shown.
// Every read and write is identity-bound; the accepted 消息 tab badge is unchanged (DR-M9-4).
import { useRef, useState } from 'preact/hooks';
import { errCode, m9ErrorKey, type Page, useM9Live } from '../community.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { mutate } from '../messaging.ts';
import { type AccountNoticeItem, type CenterSummary, centerCount, type ServiceItem, type SocialItem, socialKindKey, targetHref, throughOf } from '../notification-center.ts';
import type { ScreenProps } from '../session.ts';
import { codeKey } from '../m10.ts';
import { beijingTime, dynKey } from '../visit.ts';
import { reasonKey } from './Community.tsx';
import { MessagesSegments } from './Messages.tsx';
import { Icon, type IconName } from '../components/Icon.tsx';
import { Busy, EmptyState, PillRow, revealFocused, ThreadAvatar } from './messagingViews.tsx';

// VI-2C (AUTH-VI-2C): presentation only — the actor's initial avatar on social items (a name the item already
// carries) or a neutral type icon, the unread dot, scrolling category chips with the server counts, a guarded
// 全部已读 / 标为已读. The same reads, writes, test ids and accessible names; the 消息 badge is unchanged (O3).
const SOCIAL_ICON: Record<string, IconName> = { post_liked: 'heart', post_commented: 'comment', comment_replied: 'comment', new_follower: 'person' };

type Cat = 'social' | 'services' | 'messaging' | 'rewards';

function List({ category, onRead }: { category: 'social' | 'services'; onRead: () => void }) {
  const { t } = useI18n();
  const live = useM9Live<Page<SocialItem | ServiceItem>>(`/api/me/notification-center?category=${category}`, 'member');
  const [note, setNote] = useState<string | null>(null);
  // AUTH-VI-2C-FIX-1: one in-flight guard PER OPERATION, not per list. A second activation of the same pending
  // operation (the same notification, or 全部已读) is ignored synchronously; a read of a DIFFERENT notification is
  // never suppressed (the accepted open-and-mark-read behaviour). Keys: `id:<id>` and `all`.
  const pending = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  if (live.status !== 200 || !live.data) return <p class="muted">{t(live.status === null ? 'common.loading' : 'common.loadError')}</p>;
  const items = live.data.items;
  const read = async (key: string, body: Record<string, unknown>) => {
    if (pending.current.has(key)) return;
    pending.current.add(key);
    setBusy(new Set(pending.current));
    try {
      const r = await mutate('/api/me/notification-center/read', { category, ...body });
      if (r.kind === 'done' && r.status !== 200) setNote(t(m9ErrorKey(r.status, errCode(r.data))));
      live.reload();
      onRead();
    } finally {
      pending.current.delete(key);
      setBusy(new Set(pending.current));
    }
  };
  const allBusy = busy.has('all');
  const through = throughOf(items);
  return (
    <>
      {items.some((i) => !i.read) && through && (
        <button type="button" class="btn secondary compact center-read-all" data-testid="notice-read-all" disabled={allBusy} aria-busy={allBusy} onClick={() => void read('all', { through })}>
          {allBusy ? <Busy /> : <Icon name="check" size={18} />}
          {t('m9.n.readAll')}
        </button>
      )}
      {items.length === 0 ? (
        <EmptyState icon="bell" text={t('m9.n.empty')} testId="center-empty" />
      ) : (
        <div class="card chat-list" data-testid="center-list" data-category={category}>
          {items.map((i) => {
            const href = targetHref(i.target);
            const social = category === 'social' ? (i as SocialItem) : null;
            // M10 (Batch 3): account notices carry `kind`; the accepted M07 service notices keep `type`.
            const m10 = !social && typeof (i as Partial<AccountNoticeItem>).kind === 'string' ? (i as unknown as AccountNoticeItem) : null;
            const label = social ? t(socialKindKey(social.kind)) : m10 ? t(codeKey('n', m10.kind)) : t(dynKey(`notice.type.${(i as ServiceItem).type}`, 'notices.label'));
            const avatar = social?.actor ? <ThreadAvatar name={social.actor.display_name} /> : <ThreadAvatar icon={social ? SOCIAL_ICON[social.kind] ?? 'bell' : m10 ? 'bell' : 'calendar'} />;
            const content = (
              <span class="chat-main">
                <strong>
                  {!i.read && <span class="tab-badge m9-dot" data-testid="center-unread" aria-label={t('m9.n.unread')} />}
                  {social?.actor ? `${social.actor.display_name} ` : ''}
                  {label}
                </strong>
                {social?.excerpt && <small class="m9-text">"{social.excerpt}"</small>}
                {social?.reason && <small class="muted">{t('m9.reasonPrefix')}{t(reasonKey(social.reason))}</small>}
                {m10?.detail.reason && <small class="muted">{t('m9.reasonPrefix')}{t(codeKey('reason', m10.detail.reason))}</small>}
                {m10?.detail.outcome && <small class="muted">{t(codeKey('outcome', m10.detail.outcome))}</small>}
                <small class="muted center-time">{beijingTime(i.at)}</small>
              </span>
            );
            const attrs = { 'data-testid': 'center-item', 'data-id': i.id, 'data-kind': social ? social.kind : m10 ? m10.kind : (i as ServiceItem).type, 'data-read': String(i.read) };
            return href ? (
              <a class={i.read ? 'list-item chat-row center-row' : 'list-item chat-row center-row unread-row'} key={i.id} href={href} {...attrs} onClick={() => !i.read && void read(`id:${i.id}`, { ids: [i.id] })}>
                {avatar}
                {content}
                <span class="chevron" aria-hidden="true">
                  <Icon name="chevron" size={20} />
                </span>
              </a>
            ) : (
              <div class={i.read ? 'list-item chat-row center-row' : 'list-item chat-row center-row unread-row'} key={i.id} {...attrs}>
                {avatar}
                {content}
                {!i.read && (
                  <button type="button" class="btn secondary compact" data-testid="center-mark" disabled={busy.has(`id:${i.id}`)} onClick={() => void read(`id:${i.id}`, { ids: [i.id] })}>
                    {t('m9.n.markRead')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {note && <p class="notice" role="status">{note}</p>}
    </>
  );
}

export function NotificationCenter({ session }: ScreenProps) {
  const { t } = useI18n();
  const member = Boolean(session.actingPersonaId);
  const summary = useM9Live<CenterSummary>(member ? '/api/me/notification-center/summary' : null, 'member');
  const [cat, setCat] = useState<Cat>('social');
  if (!member) return <p class="muted" data-testid="m9-sign-in">{t('messages.signIn')}</p>;
  const s = summary.status === 200 ? summary.data : null;
  const chip = (c: Cat, key: MessageKey, n: number | null, disabled = false) => (
    <button key={c} type="button" disabled={disabled} title={disabled ? t('m9.n.rewardsSoon') : undefined} aria-pressed={cat === c} class={cat === c ? 'filter-chip selected' : 'filter-chip'} data-testid={`center-cat-${c}`} onClick={() => setCat(c)} onFocus={revealFocused}>
      {t(key)}
      {n !== null && n > 0 && <span class="m9-count" data-testid={`center-count-${c}`}> {n > 99 ? '99+' : n}</span>}
    </button>
  );
  return (
    <>
      <MessagesSegments current="notifications" />
      <p class="muted center-total" data-testid="center-total">
        {t('m9.n.total', { n: centerCount(s) })}
      </p>
      <PillRow label={t('vi2c.cats.aria')}>
        {chip('social', 'm9.n.cat.social', s?.social_unread ?? null)}
        {chip('services', 'm9.n.cat.services', s?.services_unread ?? null)}
        {chip('messaging', 'm9.n.cat.messaging', s ? s.messaging.unread_total + s.messaging.requests_incoming : null)}
        {chip('rewards', 'm9.n.cat.rewards', null, true)}
      </PillRow>
      {cat === 'rewards' && <p class="muted">{t('m9.n.rewardsSoon')}</p>}
      {cat === 'messaging' && (
        <div class="card center-messaging" data-testid="center-messaging">
          <p class="center-messaging-text">
            <Icon name="chat" size={22} />
            <span>{t('m9.n.messagingCounts', { unread: s?.messaging.unread_total ?? 0, requests: s?.messaging.requests_incoming ?? 0 })}</span>
          </p>
          <a class="btn secondary" href="#/messages" data-testid="center-open-messages">
            {t('m9.seg.conversations')}
          </a>
        </div>
      )}
      {(cat === 'social' || cat === 'services') && <List key={cat} category={cat} onRead={summary.reload} />}
      {/* RW-B2 (D-RW-B2-1): the accepted 奖励 chip stays disabled; the rewards notices and their read state are on the
          rewards screen, linked here with the server's own unread count. */}
      <a class="list-item chat-row center-rewards" href="#/rewards-notices" data-testid="rw-center-link">
        <ThreadAvatar icon="leaf" />
        <span class="chat-main">
          <strong>{t('m9.n.cat.rewards')}</strong>
          <small>{t('m9.n.rewardsSoon')}</small>
        </span>
        {s && s.rewards_unread > 0 && (
          <span class="m9-count unread-pill" data-testid="rw-center-count">
            {s.rewards_unread > 99 ? '99+' : s.rewards_unread}
          </span>
        )}
        <span class="chevron" aria-hidden="true">
          <Icon name="chevron" size={20} />
        </span>
      </a>
    </>
  );
}
