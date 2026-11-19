// 发现 tab (M04 T5; WF_C01, WF_C02, WF_C05; PR-020, 022, 023). Role-aware CONTENT, chosen
// from the server-derived `discovery` flags on GET /api/me (refreshed every ~3 s):
//   companion  → C01 order list with a 列表/地图 toggle (C02 schematic)
//   requester  → C05 companion directory
//   both       → a segmented control
//   neither    → an explanatory locked state; no discovery data is requested at all.
// The flags only decide what to OFFER. Every request is re-checked by the server, and a
// 401/403/404 from a list is final for that view (useLive), so a persona who loses
// eligibility while the screen is open loses the data at once.
import { useEffect, useState } from 'preact/hooks';
import { DistrictMap } from '../components/DistrictMap.tsx';
import {
  AREA_CODES,
  cardsOfBucket,
  type CompanionFilter,
  companionQuery,
  type DiscoveryResult,
  EMPTY_COMPANION_FILTER,
  EMPTY_ORDER_FILTER,
  type MeDiscovery,
  ORDER_CATEGORIES,
  type OrderFilter,
  orderQuery,
  PLACE_TYPES,
  PROFILE_ACTIVITIES,
  type ProfileList,
  rangeInverted,
} from '../discover.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { ListingCard, ProfileCard } from './discoverViews.tsx';

type Mode = 'orders' | 'companions';

export function Discover({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const me = useLive<MeDiscovery>('/api/me');
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    if (me.status === 401) void refreshSession();
  }, [me.status]);

  if (me.status === null) return <p class="muted">{t('disc.loading')}</p>;
  if (me.status === 401) return <Locked noPersona />;
  if (me.status !== 200 || !me.data) return <p class="error">{t(me.status === 0 ? 'error.offline' : 'common.loadError')}</p>;

  const flags = me.data.discovery ?? { orders: false, companions: false };
  const available: Mode[] = [...(flags.orders ? (['orders'] as const) : []), ...(flags.companions ? (['companions'] as const) : [])];
  if (available.length === 0) return <Locked />;
  const current: Mode = mode !== null && available.includes(mode) ? mode : available[0]!;

  return (
    <>
      {available.length > 1 && (
        <div class="segmented" role="group" aria-label={t('disc.seg.aria')} data-testid="discover-segments">
          {available.map((m) => (
            <button
              key={m}
              type="button"
              class={m === current ? 'choice selected' : 'choice'}
              aria-pressed={m === current}
              onClick={() => setMode(m)}
            >
              {t(m === 'orders' ? 'disc.seg.orders' : 'disc.seg.companions')}
            </button>
          ))}
        </div>
      )}
      {current === 'orders' ? <OrderDiscovery /> : <CompanionDirectory />}
    </>
  );
}

function Locked({ noPersona = false }: { noPersona?: boolean }) {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid="discover-locked">
      <h2>{t('disc.locked.title')}</h2>
      <p>{t(noPersona ? 'disc.locked.noPersona' : 'disc.locked.body')}</p>
      {noPersona && (
        <a class="btn secondary" href="#/demo">
          {t('me.none.link')}
        </a>
      )}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  testId: string;
}) {
  const { t } = useI18n();
  return (
    <label class="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)} data-testid={testId}>
        <option value="">{t('disc.filter.any')}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Shared error rendering for a discovery list request. */
function listProblem(t: (k: MessageKey) => string, status: number | null): string | null {
  if (status === null || status === 200) return null;
  if (status === 0) return t('error.offline');
  if (status === 400) return t('disc.filter.invalid');
  return t('common.loadError');
}

/** C01 list and C02 schematic over ONE response (list = map by construction, AC1). */
function OrderDiscovery() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<OrderFilter>(EMPTY_ORDER_FILTER);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [district, setDistrict] = useState('');
  const live = useLive<DiscoveryResult>(`/api/discover/orders${orderQuery(filter)}`);
  const set = (k: keyof OrderFilter) => (v: string) => setFilter((f) => ({ ...f, [k]: v }));

  if (live.status === 401 || live.status === 403) return <Locked noPersona={live.status === 401} />;
  const problem = listProblem(t, live.status);
  const result = live.status === 200 ? live.data : null;
  const selectedCards = result && district ? cardsOfBucket(result, district) : [];

  return (
    <>
      <p class="sim-badge">{t('disc.sim')}</p>
      <details class="card filters" data-testid="order-filters">
        <summary>{t('disc.filter.title')}</summary>
        <Select label={t('disc.filter.category')} value={filter.category} onChange={set('category')} testId="filter-category"
          options={ORDER_CATEGORIES.map((c) => ({ value: c, label: codeLabel(t, 'category', c) }))} />
        <Select label={t('disc.filter.area')} value={filter.area} onChange={set('area')} testId="filter-area"
          options={AREA_CODES.map((a) => ({ value: a, label: codeLabel(t, 'area', a) }))} />
        <Select label={t('disc.filter.place')} value={filter.place} onChange={set('place')} testId="filter-place"
          options={PLACE_TYPES.map((p) => ({ value: p, label: codeLabel(t, 'place', p) }))} />
        <label class="field">
          <span>{t('disc.filter.from')}</span>
          <input type="date" value={filter.from} onInput={(e) => set('from')((e.target as HTMLInputElement).value)} data-testid="filter-from" />
        </label>
        <label class="field">
          <span>{t('disc.filter.to')}</span>
          <input type="date" value={filter.to} onInput={(e) => set('to')((e.target as HTMLInputElement).value)} data-testid="filter-to" />
        </label>
        <button type="button" class="btn secondary" onClick={() => setFilter(EMPTY_ORDER_FILTER)} data-testid="filter-clear">
          {t('disc.filter.clear')}
        </button>
      </details>

      <div class="segmented" role="group" aria-label={t('disc.view.aria')} data-testid="view-toggle">
        {(['list', 'map'] as const).map((v) => (
          <button key={v} type="button" class={v === view ? 'choice selected' : 'choice'} aria-pressed={v === view} onClick={() => setView(v)} data-view={v}>
            {t(v === 'list' ? 'disc.view.list' : 'disc.view.map')}
          </button>
        ))}
      </div>

      {rangeInverted(filter) && (
        <p class="error" role="alert" data-testid="range-invalid">
          {t('disc.filter.invalid')}
        </p>
      )}
      {problem && (
        <p class="error" role="alert" data-testid="discover-error">
          {problem}
        </p>
      )}
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      {live.status === null && <p class="muted">{t('disc.loading')}</p>}

      {result && view === 'list' && (
        <section class="card" data-testid="listing-list" data-total={result.total}>
          <h2>{t('disc.count', { n: result.total })}</h2>
          {result.items.length === 0 ? (
            <p class="muted" data-testid="listing-empty">{t('disc.empty')}</p>
          ) : (
            result.items.map((item) => <ListingCard key={item.ref} item={item} />)
          )}
        </section>
      )}

      {result && view === 'map' && (
        <section class="card" data-testid="listing-map" data-total={result.total}>
          <DistrictMap areas={result.areas} selected={district} onSelect={setDistrict} />
          <p class="muted">{t('map.hint')}</p>
          {district === '' ? (
            <p class="muted">{t('map.none')}</p>
          ) : (
            <div data-testid="map-selection" data-area={district}>
              <h3 class="sub-title">{t('map.selected', { area: codeLabel(t, 'area', district), n: selectedCards.length })}</h3>
              {selectedCards.length === 0 ? <p class="muted">{t('disc.empty')}</p> : selectedCards.map((item) => <ListingCard key={item.ref} item={item} />)}
            </div>
          )}
        </section>
      )}

      <a class="btn secondary" href="#/companion-profile" data-testid="own-profile-link">
        {t('comp.own.link')}
      </a>
    </>
  );
}

/** C05 directory for verified requesters. */
function CompanionDirectory() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<CompanionFilter>(EMPTY_COMPANION_FILTER);
  const live = useLive<ProfileList>(`/api/companions${companionQuery(filter)}`);
  const set = (k: keyof CompanionFilter) => (v: string) => setFilter((f) => ({ ...f, [k]: v }));

  if (live.status === 401 || live.status === 403) return <Locked noPersona={live.status === 401} />;
  const problem = listProblem(t, live.status);
  const list = live.status === 200 ? live.data : null;
  return (
    <>
      <p class="sim-badge">{t('comp.sim')}</p>
      <details class="card filters" data-testid="companion-filters">
        <summary>{t('disc.filter.title')}</summary>
        <Select label={t('comp.filter.activity')} value={filter.activity} onChange={set('activity')} testId="filter-activity"
          options={PROFILE_ACTIVITIES.map((a) => ({ value: a, label: codeLabel(t, 'category', a) }))} />
        <Select label={t('disc.filter.area')} value={filter.area} onChange={set('area')} testId="filter-companion-area"
          options={AREA_CODES.map((a) => ({ value: a, label: codeLabel(t, 'area', a) }))} />
      </details>
      {problem && (
        <p class="error" role="alert" data-testid="discover-error">
          {problem}
        </p>
      )}
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      {live.status === null && <p class="muted">{t('disc.loading')}</p>}
      {list && (
        <section class="card" data-testid="profile-list" data-total={list.total}>
          <h2>{t('comp.count', { n: list.total })}</h2>
          {list.items.length === 0 ? <p class="muted">{t('comp.empty')}</p> : list.items.map((p) => <ProfileCard key={p.profile_id} p={p} />)}
        </section>
      )}
    </>
  );
}
