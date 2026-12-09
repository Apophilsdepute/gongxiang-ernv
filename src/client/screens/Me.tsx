// 我的: the acting persona's profile and editable 个人简介, plus (M02) the simulated
// verification status, server-derived capabilities and the 服务对象 list.
// Name, role label, area and bio are fictional content: shown as stored, never translated.
// Every status and capability shown here comes from the server; nothing is computed locally.
// VI-2E (AUTH-VI-2E; VI_2E_T0.md §4): the dashboard is regrouped (identity header, restriction banner, rewards,
// companionship, messages and community, family, bio, account and safety, moderation). Each entry keeps its
// accepted visibility condition, destination and test id; only grouping, order and presentation changed.
import { useEffect, useState } from 'preact/hooks';
import { isValidBio, MAX_BIO_CHARS } from '../../domain/access.ts';
import { api } from '../api.ts';
import { Icon } from '../components/Icon.tsx';
import { authLabelKey, checkResultKey, relationKey } from '../messages.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';
import { RestrictionBanner, useOwnEnforcement } from './Enforcement.tsx';
import { MenuRow, ProfileHeader, RewardsCard, Section, ShortcutTile } from './meViews.tsx';

type Capabilities = { social: boolean; requester: boolean; companion: boolean };
type Me = {
  id: string;
  display_name: string;
  age: number;
  area_label: string;
  role_label: string;
  bio: string;
  status: 'active' | 'restricted';
  verification: Record<'phone' | 'identity' | 'student' | 'orientation', string>;
  capabilities: Capabilities;
  /** Server-derived (M03): e.g. ['moderator'] for an active, verified grant holder. */
  roles?: string[];
  /** Server-derived (M04): which discovery views apply; `orders` is the companion's view (with its own-profile link). */
  discovery?: { orders: boolean; companions: boolean };
};
type RecipientItem = {
  id: string;
  display_name: string;
  has_account: boolean;
  relation: string;
  can_act: boolean;
  authorization_label: string;
};

const CHECKS = [
  ['phone', 'check.phone'],
  ['identity', 'check.identity'],
  ['student', 'check.student'],
  ['orientation', 'check.orientation'],
] as const satisfies readonly (readonly [keyof Me['verification'], MessageKey])[];

const CAPS = [
  ['social', 'cap.social'],
  ['requester', 'cap.requester'],
  ['companion', 'cap.companion'],
] as const satisfies readonly (readonly [keyof Capabilities, MessageKey])[];

function Verification({ me }: { me: Me }) {
  const { t } = useI18n();
  return (
    <div class="card" data-testid="verification">
      <h2>{t('me.verify.title')}</h2>
      <p class="sim-badge">{t('sim.badge')}</p>
      <div class="row">
        <span>{t('me.verify.status')}</span>
        <strong class={me.status === 'active' ? 'badge ok' : 'badge warn'}>
          {t(me.status === 'active' ? 'status.active' : 'status.restricted')}
        </strong>
      </div>
      {CHECKS.map(([check, label]) => (
        <div class="row" key={check} data-check={check}>
          <span>{t(label)}</span>
          <span class={me.verification[check] === 'passed' ? 'badge ok' : 'badge'}>
            {t(checkResultKey(me.verification[check]))}
          </span>
        </div>
      ))}
      <h3 class="sub-title">{t('cap.title')}</h3>
      {CAPS.map(([cap, label]) => (
        <div class="row" key={cap} data-cap={cap}>
          <span>{t(label)}</span>
          <strong class={me.capabilities[cap] ? 'badge ok' : 'badge'}>{t(me.capabilities[cap] ? 'cap.yes' : 'cap.no')}</strong>
        </div>
      ))}
      <p class="muted">{t('cap.serverNote')}</p>
    </div>
  );
}

function Recipients({ refreshSession }: Pick<ScreenProps, 'refreshSession'>) {
  const { t } = useI18n();
  const [items, setItems] = useState<RecipientItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.get<RecipientItem[]>('/api/me/recipients').then((res) => {
      if (res.status === 200 && res.data) setItems(res.data);
      else if (res.status === 401) void refreshSession(); // persona gone (e.g. reset elsewhere)
      else setFailed(true);
    });
  }, []);
  return (
    <div class="card vi2e-section" data-testid="recipients">
      <h2 class="vi2e-section-title">{t('rcp.title')}</h2>
      {items === null && !failed && <p class="muted">{t('common.loading')}</p>}
      {failed && <p class="error">{t('common.loadError')}</p>}
      {items?.length === 0 && <p class="muted">{t('rcp.empty')}</p>}
      {items?.map((r) => (
        <a class="list-item vi2e-row" key={r.id} href={`#/family/${r.id}`} data-recipient={r.id}>
          <span class="vi2e-icon" aria-hidden="true">
            <Icon name="people" size={22} />
          </span>
          <span class="vi2e-row-text">
            <strong>{r.display_name}</strong>
            <small>
              {t(relationKey(r.relation))} · {t(r.has_account ? 'rcp.hasAccount' : 'rcp.noAccount')}
            </small>
            <small>{t(authLabelKey(r.authorization_label))}</small>
            <small>{t(r.can_act ? 'rcp.canAct' : 'rcp.cannotAct')}</small>
          </span>
          <span class="chevron">{t('rcp.view')} ›</span>
        </a>
      ))}
    </div>
  );
}

/**
 * M03 (unchanged condition): the order entry is offered only when /api/me/recipients has an entry with
 * can_act. Presentation only; every order API re-checks authority.
 */
function useCanAct(): boolean {
  const [canAct, setCanAct] = useState(false);
  useEffect(() => {
    api.get<RecipientItem[]>('/api/me/recipients').then((res) => {
      if (res.status === 200 && res.data) setCanAct(res.data.some((r) => r.can_act));
    });
  }, []);
  return canAct;
}

function NoPersona({ operator }: { operator: boolean }) {
  const { t } = useI18n();
  return (
    <div class="card empty">
      <h2>{t(operator ? 'me.none.title' : 'me.guest.title')}</h2>
      <p>{t(operator ? 'me.none.body' : 'me.guest.body')}</p>
      <a class={operator ? 'btn' : 'btn secondary'} href="#/demo">
        {t(operator ? 'me.none.link' : 'me.guest.link')}
      </a>
    </div>
  );
}

function Profile({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);
  const enforcement = useOwnEnforcement();
  const canAct = useCanAct();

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
      setError(res.status === 0 ? 'error.offline' : 'me.bio.failed');
    }
  }

  if (!me) return <p class="muted">{t('common.loading')}</p>;
  const moderator = (me.roles ?? []).includes('moderator');
  const length = [...draft].length;
  return (
    <>
      <ProfileHeader
        name={me.display_name}
        lines={[me.role_label, `${t('me.age', { age: me.age })} · ${me.area_label}`]}
        status={
          <strong class={me.status === 'active' ? 'badge ok' : 'badge warn'} data-testid="vi2e-status">
            {t(me.status === 'active' ? 'status.active' : 'status.restricted')}
          </strong>
        }
        note={t('me.fictional')}
      />
      {/* D-VI-2E-5: the restriction banner directly below the identity header, above every shortcut. */}
      <RestrictionBanner data={enforcement} />
      <RewardsCard title={t('rw.title')} hint={t('rw.entryHint')} mascot={me.status === 'active' && enforcement?.status === 'active'} />
      <Section title={t('vi2e.group.care')} testId="m05-entries" variant="grid">
        {/* M03: shown only when a served recipient has can_act; the order APIs re-check authority. */}
        {canAct && <ShortcutTile href="#/orders" testId="entry-orders" icon="list" title={t('me.entry.orders')} hint={t('me.entry.ordersHint')} />}
        {/* M05 (B3-D1) and M06 (B3-Q1): server-scoped lists for any acting persona. */}
        <ShortcutTile href="#/negotiations" testId="entry-negotiations" icon="comment" title={t('me.entry.negotiations')} hint={t('me.entry.negotiationsHint')} />
        <ShortcutTile href="#/bookings" testId="entry-bookings" icon="calendar" title={t('me.entry.bookings')} hint={t('me.entry.bookingsHint')} />
        {/* M10 (Batch 3): favorites and recurring plans; every list is server-scoped. */}
        <ShortcutTile href="#/favorites" testId="entry-favorites" icon="heart" title={t('m10.title.favorites')} hint={t('m10.me.favoritesHint')} />
        <ShortcutTile href="#/plans" testId="entry-plans" icon="repeat" title={t('m10.title.plans')} hint={t('m10.me.plansHint')} />
        {/* D-VI-2E-3: the existing read-only own profile, under the same server flag as its 发现 entry. */}
        {me.discovery?.orders === true && (
          <ShortcutTile href="#/companion-profile" testId="entry-companion-profile" icon="person" title={t('vi2e.companionProfile')} hint={t('vi2e.companionProfileHint')} />
        )}
      </Section>
      <Section title={t('vi2e.group.social')} testId="vi2e-social">
        {/* M08 (Batch 3): messages, requests and the block list. */}
        <MenuRow href="#/messages" testId="entry-messages" icon="chat" title={t('me.messagesLink')} />
        {/* M07 (Batch 4): the acting account's own simulated notices (read-only). */}
        <MenuRow href="#/notices" testId="entry-notices" icon="bell" title={t('me.entry.notices')} hint={t('me.entry.noticesHint')} />
        {/* M09 (Batch 3): own posts and simulated media authorization; both lists are server-scoped. */}
        <MenuRow href="#/me-posts" testId="entry-me-posts" icon="pen" title={t('me.entry.mePosts')} />
        <MenuRow href="#/media-auth" testId="entry-media-auth" icon="image" title={t('me.entry.mediaAuth')} hint={t('me.entry.mediaAuthHint')} />
      </Section>
      <Recipients refreshSession={refreshSession} />
      <div class="card">
        <h2>{t('me.bio.title')}</h2>
        {editing ? (
          <>
            <label class="field">
              <span class="muted">{t('me.bio.counter', { count: length, max: MAX_BIO_CHARS })}</span>
              <textarea
                value={draft}
                maxLength={MAX_BIO_CHARS * 2}
                onInput={(e) => setDraft(e.currentTarget.value)}
                disabled={pending}
                aria-label={t('me.bio.title')}
              />
            </label>
            {length > MAX_BIO_CHARS && <p class="error">{t('me.bio.tooLong', { max: MAX_BIO_CHARS })}</p>}
            {error && <p class="error">{t(error)}</p>}
            <p />
            <div class="btn-row">
              <button type="button" class="btn secondary" onClick={() => setEditing(false)} disabled={pending}>
                {t('me.bio.cancel')}
              </button>
              <button type="button" class="btn" onClick={save} disabled={pending || !isValidBio(draft)} aria-busy={pending}>
                {pending && <span class="spinner" aria-hidden="true" />}
                {pending ? t('me.bio.saving') : t('me.bio.save')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p class="bio">{me.bio}</p>
            {saved && <p class="muted">{t('me.bio.saved')}</p>}
            <button
              type="button"
              class="btn secondary"
              onClick={() => {
                setDraft(me.bio);
                setSaved(false);
                setEditing(true);
              }}
            >
              {t('me.bio.edit')}
            </button>
          </>
        )}
      </div>
      <Section title={t('vi2e.group.account')} testId="m10-entries">
        <MenuRow href="#/enforcement" testId="entry-enforcement" icon="shield" title={t('m10.title.enforcement')} hint={t('m10.me.enforcementHint')} />
        <MenuRow href="#/appeals" testId="entry-appeals" icon="flag" title={t('m10.title.appeals')} hint={t('m10.me.appealsHint')} />
        <MenuRow href="#/policy" testId="entry-policy" icon="book" title={t('m10.title.policy')} hint={t('m10.me.policyHint')} />
      </Section>
      <Verification me={me} />
      {/* M03 / M09: moderation entries only for a server-derived moderator role; every queue is server-scoped. */}
      {moderator && (
        <Section title={t('vi2e.group.mod')} testId="m03-entries">
          <MenuRow href="#/mod" testId="entry-mod" icon="inbox" title={t('me.entry.mod')} hint={t('me.entry.modHint')} />
          <MenuRow href="#/mod-community" testId="entry-mod-community" icon="people" title={t('me.entry.modCommunity')} hint={t('me.entry.modCommunityHint')} />
        </Section>
      )}
    </>
  );
}

export function MeScreen(props: ScreenProps) {
  return props.session.actingPersonaId ? <Profile {...props} /> : <NoPersona operator={props.session.operator} />;
}
