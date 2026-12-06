// 我的: the acting persona's profile and editable 个人简介, plus (M02) the simulated
// verification status, server-derived capabilities and the 服务对象 list.
// Name, role label, area and bio are fictional content: shown as stored, never translated.
// Every status and capability shown here comes from the server; nothing is computed locally.
import { useEffect, useState } from 'preact/hooks';
import { isValidBio, MAX_BIO_CHARS } from '../../domain/access.ts';
import { api } from '../api.ts';
import { authLabelKey, checkResultKey, relationKey } from '../messages.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';
import { RestrictionBanner, useOwnEnforcement } from './Enforcement.tsx';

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
    <div class="card" data-testid="recipients">
      <h2>{t('rcp.title')}</h2>
      {items === null && !failed && <p class="muted">{t('common.loading')}</p>}
      {failed && <p class="error">{t('common.loadError')}</p>}
      {items?.length === 0 && <p class="muted">{t('rcp.empty')}</p>}
      {items?.map((r) => (
        <a class="list-item" key={r.id} href={`#/family/${r.id}`} data-recipient={r.id}>
          <span>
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
 * M03 entry points. Shown only when the SERVER says so: an order entry when /api/me/recipients
 * has an entry with can_act, a moderation entry when /api/me roles has 'moderator'.
 * This is presentation only; every order and moderation API re-checks authority.
 */
function M03Entries({ roles }: { roles: string[] }) {
  const { t } = useI18n();
  const [canAct, setCanAct] = useState(false);
  useEffect(() => {
    api.get<RecipientItem[]>('/api/me/recipients').then((res) => {
      if (res.status === 200 && res.data) setCanAct(res.data.some((r) => r.can_act));
    });
  }, []);
  const moderator = roles.includes('moderator');
  if (!canAct && !moderator) return null;
  return (
    <div class="card" data-testid="m03-entries">
      <h2>{t('me.entry.title')}</h2>
      {canAct && (
        <a class="list-item" href="#/orders" data-testid="entry-orders">
          <span>
            <strong>{t('me.entry.orders')}</strong>
            <small>{t('me.entry.ordersHint')}</small>
          </span>
          <span class="chevron">›</span>
        </a>
      )}
      {moderator && (
        <a class="list-item" href="#/mod" data-testid="entry-mod">
          <span>
            <strong>{t('me.entry.mod')}</strong>
            <small>{t('me.entry.modHint')}</small>
          </span>
          <span class="chevron">›</span>
        </a>
      )}
      {/* M09 (Batch 3): community moderation; the queue itself is server-scoped (role and conflicts of interest). */}
      {moderator && (
        <a class="list-item" href="#/mod-community" data-testid="entry-mod-community">
          <span>
            <strong>{t('me.entry.modCommunity')}</strong>
            <small>{t('me.entry.modCommunityHint')}</small>
          </span>
          <span class="chevron">›</span>
        </a>
      )}
    </div>
  );
}

/** M05 (B3-D1): entry to 我的协商 for any acting persona; the list itself is server-scoped. */
function NegotiationsEntry() {
  const { t } = useI18n();
  return (
    <div class="card" data-testid="m05-entries">
      <a class="list-item" href="#/negotiations" data-testid="entry-negotiations">
        <span>
          <strong>{t('me.entry.negotiations')}</strong>
          <small>{t('me.entry.negotiationsHint')}</small>
        </span>
        <span class="chevron">›</span>
      </a>
      {/* M06 (B3-Q1): 我的预约; the list itself is server-scoped to the caller's own bookings. */}
      <a class="list-item" href="#/bookings" data-testid="entry-bookings">
        <span>
          <strong>{t('me.entry.bookings')}</strong>
          <small>{t('me.entry.bookingsHint')}</small>
        </span>
        <span class="chevron">›</span>
      </a>
      {/* M07 (Batch 4): the acting account's own simulated notices (read-only). */}
      <a class="list-item" href="#/notices" data-testid="entry-notices">
        <span>
          <strong>{t('me.entry.notices')}</strong>
          <small>{t('me.entry.noticesHint')}</small>
        </span>
        <span class="chevron">›</span>
      </a>
      {/* M09 (Batch 3): own posts and simulated media authorization; both lists are server-scoped. */}
      <a class="list-item" href="#/me-posts" data-testid="entry-me-posts">
        <span>
          <strong>{t('me.entry.mePosts')}</strong>
        </span>
        <span class="chevron">›</span>
      </a>
      <a class="list-item" href="#/media-auth" data-testid="entry-media-auth">
        <span>
          <strong>{t('me.entry.mediaAuth')}</strong>
          <small>{t('me.entry.mediaAuthHint')}</small>
        </span>
        <span class="chevron">›</span>
      </a>
      {/* M08 (Batch 3): messages, requests and the block list. */}
      <a class="list-item" href="#/messages" data-testid="entry-messages">
        <span>
          <strong>{t('me.messagesLink')}</strong>
        </span>
        <span class="chevron">›</span>
      </a>
    </div>
  );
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
  const length = [...draft].length;
  return (
    <>
      <div class="card">
        <h2>{me.display_name}</h2>
        <p>
          {me.role_label} · {t('me.age', { age: me.age })} · {me.area_label}
        </p>
        <p class="muted">{t('me.fictional')}</p>
      </div>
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
              <button type="button" class="btn" onClick={save} disabled={pending || !isValidBio(draft)}>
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
      <M03Entries roles={me.roles ?? []} />
      <NegotiationsEntry />
      <M10Entries />
      <RewardsEntry />
      <Verification me={me} />
      <Recipients refreshSession={refreshSession} />
    </>
  );
}

/** M10 (Batch 3): favorites, recurring plans, account status and appeals; every list is server-scoped. */
function M10Entries() {
  const { t } = useI18n();
  const status = useOwnEnforcement();
  const entry = (href: string, id: string, title: MessageKey, hint: MessageKey) => (
    <a class="list-item" href={href} data-testid={id}>
      <span>
        <strong>{t(title)}</strong>
        <small>{t(hint)}</small>
      </span>
      <span class="chevron">›</span>
    </a>
  );
  return (
    <>
      <RestrictionBanner data={status} />
      <div class="card" data-testid="m10-entries">
        {entry('#/favorites', 'entry-favorites', 'm10.title.favorites', 'm10.me.favoritesHint')}
        {entry('#/plans', 'entry-plans', 'm10.title.plans', 'm10.me.plansHint')}
        {entry('#/enforcement', 'entry-enforcement', 'm10.title.enforcement', 'm10.me.enforcementHint')}
        {entry('#/appeals', 'entry-appeals', 'm10.title.appeals', 'm10.me.appealsHint')}
        {entry('#/policy', 'entry-policy', 'm10.title.policy', 'm10.me.policyHint')}
      </div>
    </>
  );
}

/** RW-B2: 我的奖励 (the viewer's own points, growth, coupons, wardrobe and notices; server-scoped). */
function RewardsEntry() {
  const { t } = useI18n();
  return (
    <div class="card" data-testid="rw-entries">
      <a class="list-item" href="#/rewards" data-testid="entry-rewards">
        <span>
          <strong>{t('rw.title')}</strong>
          <small>{t('rw.entryHint')}</small>
        </span>
        <span class="chevron">›</span>
      </a>
    </div>
  );
}

export function MeScreen(props: ScreenProps) {
  return props.session.actingPersonaId ? <Profile {...props} /> : <NoPersona operator={props.session.operator} />;
}
