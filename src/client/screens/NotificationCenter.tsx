// M09 Batch 3 (M09_PLAN.md §F, §F.3; OD-M9-30…33): 消息 → 通知 (#/notifications). Categories: 社交 (social
// notices), 服务 (the M07 service notices with read state), 消息 (M08 counts only, linking to the
// conversations; never per-message items) and 奖励 (RW-B2: a link to the rewards notices; the chip stays disabled). Items come from the server's single
// live projection; opening an item marks it read; "mark all read" covers the items up to the newest shown.
// Every read and write is identity-bound; the accepted 消息 tab badge is unchanged (DR-M9-4).
import { useState } from 'preact/hooks';
import { errCode, m9ErrorKey, type Page, useM9Live } from '../community.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { mutate } from '../messaging.ts';
import { type AccountNoticeItem, type CenterSummary, centerCount, type ServiceItem, type SocialItem, socialKindKey, targetHref, throughOf } from '../notification-center.ts';
import type { ScreenProps } from '../session.ts';
import { codeKey } from '../m10.ts';
import { beijingTime, dynKey } from '../visit.ts';
import { reasonKey } from './Community.tsx';
import { MessagesSegments } from './Messages.tsx';

type Cat = 'social' | 'services' | 'messaging' | 'rewards';

function List({ category, onRead }: { category: 'social' | 'services'; onRead: () => void }) {
  const { t } = useI18n();
  const live = useM9Live<Page<SocialItem | ServiceItem>>(`/api/me/notification-center?category=${category}`, 'member');
  const [note, setNote] = useState<string | null>(null);
  if (live.status !== 200 || !live.data) return <p class="muted">{t(live.status === null ? 'common.loading' : 'common.loadError')}</p>;
  const items = live.data.items;
  async function read(body: Record<string, unknown>) {
    const r = await mutate('/api/me/notification-center/read', { category, ...body });
    if (r.kind === 'done' && r.status !== 200) setNote(t(m9ErrorKey(r.status, errCode(r.data))));
    live.reload();
    onRead();
  }
  const through = throughOf(items);
  return (
    <>
      {items.some((i) => !i.read) && through && (
        <button type="button" class="btn secondary small" data-testid="notice-read-all" onClick={() => void read({ through })}>
          {t('m9.n.readAll')}
        </button>
      )}
      {items.length === 0 ? (
        <div class="card empty" data-testid="center-empty">
          <p>{t('m9.n.empty')}</p>
        </div>
      ) : (
        <div class="card" data-testid="center-list" data-category={category}>
          {items.map((i) => {
            const href = targetHref(i.target);
            const social = category === 'social' ? (i as SocialItem) : null;
            // M10 (Batch 3): account notices carry `kind`; the accepted M07 service notices keep `type`.
            const m10 = !social && typeof (i as Partial<AccountNoticeItem>).kind === 'string' ? (i as unknown as AccountNoticeItem) : null;
            const label = social ? t(socialKindKey(social.kind)) : m10 ? t(codeKey('n', m10.kind)) : t(dynKey(`notice.type.${(i as ServiceItem).type}`, 'notices.label'));
            const content = (
              <span>
                <strong>
                  {!i.read && <span class="tab-badge m9-dot" data-testid="center-unread" aria-label={t('m9.n.unread')} />}
                  {social?.actor ? `${social.actor.display_name} ` : ''}
                  {label}
                </strong>
                {social?.excerpt && <small class="m9-text">"{social.excerpt}"</small>}
                {social?.reason && <small class="muted">{t('m9.reasonPrefix')}{t(reasonKey(social.reason))}</small>}
                {m10?.detail.reason && <small class="muted">{t('m9.reasonPrefix')}{t(codeKey('reason', m10.detail.reason))}</small>}
                {m10?.detail.outcome && <small class="muted">{t(codeKey('outcome', m10.detail.outcome))}</small>}
                <small class="muted">{beijingTime(i.at)}</small>
              </span>
            );
            const attrs = { 'data-testid': 'center-item', 'data-id': i.id, 'data-kind': social ? social.kind : m10 ? m10.kind : (i as ServiceItem).type, 'data-read': String(i.read) };
            return href ? (
              <a class="list-item" key={i.id} href={href} {...attrs} onClick={() => !i.read && void read({ ids: [i.id] })}>
                {content}
                <span class="chevron">›</span>
              </a>
            ) : (
              <div class="list-item" key={i.id} {...attrs}>
                {content}
                {!i.read && (
                  <button type="button" class="btn secondary small" data-testid="center-mark" onClick={() => void read({ ids: [i.id] })}>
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
    <button key={c} type="button" disabled={disabled} aria-pressed={cat === c} class={cat === c ? 'seg-item active' : 'seg-item'} data-testid={`center-cat-${c}`} onClick={() => setCat(c)}>
      {t(key)}
      {n !== null && n > 0 && <span class="m9-count" data-testid={`center-count-${c}`}> {n > 99 ? '99+' : n}</span>}
    </button>
  );
  return (
    <>
      <MessagesSegments current="notifications" />
      <p class="muted" data-testid="center-total">
        {t('m9.n.total', { n: centerCount(s) })}
      </p>
      <div class="seg m9-chips">
        {chip('social', 'm9.n.cat.social', s?.social_unread ?? null)}
        {chip('services', 'm9.n.cat.services', s?.services_unread ?? null)}
        {chip('messaging', 'm9.n.cat.messaging', s ? s.messaging.unread_total + s.messaging.requests_incoming : null)}
        {chip('rewards', 'm9.n.cat.rewards', null, true)}
      </div>
      {cat === 'rewards' && <p class="muted">{t('m9.n.rewardsSoon')}</p>}
      {cat === 'messaging' && (
        <div class="card" data-testid="center-messaging">
          <p>{t('m9.n.messagingCounts', { unread: s?.messaging.unread_total ?? 0, requests: s?.messaging.requests_incoming ?? 0 })}</p>
          <a class="btn secondary" href="#/messages" data-testid="center-open-messages">
            {t('m9.seg.conversations')}
          </a>
        </div>
      )}
      {(cat === 'social' || cat === 'services') && <List key={cat} category={cat} onRead={summary.reload} />}
      {/* RW-B2 (D-RW-B2-1): the accepted 奖励 chip stays disabled; the rewards notices and their read state are on the
          rewards screen, linked here with the server's own unread count. */}
      <a class="list-item" href="#/rewards-notices" data-testid="rw-center-link">
        <span>
          <strong>{t('m9.n.cat.rewards')}</strong>
          <small>{t('m9.n.rewardsSoon')}</small>
        </span>
        {s && s.rewards_unread > 0 && (
          <span class="m9-count" data-testid="rw-center-count">
            {s.rewards_unread > 99 ? '99+' : s.rewards_unread}
          </span>
        )}
        <span class="chevron">›</span>
      </a>
    </>
  );
}
