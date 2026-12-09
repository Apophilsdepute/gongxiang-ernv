// M04 (T5): shared display pieces for C01/C02/C03 and C05. Everything shown comes from the
// server's structured projections; codes are translated here. There is deliberately no
// place to show an order description, a recipient or requester name, or an address: the
// API never sends them (OD-M4-4, AC5) and these views have no field for them.
import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from '../components/Icon.tsx';
import { type ListingView, type ProfileView, yuanOf } from '../discover.ts';
import { useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import { hrefFor } from '../router.ts';
import { useOrderText } from './orderViews.tsx';
import { ACTIVITY_PHOTOS, portraitStyle, withPortrait } from '../photos.ts';

// VI-2B (AUTH-VI-2B): the same projection fields as before, reordered and weighted so the activity, the
// requester's proposed price, the duration and schedule and the approximate area read at a glance.
const CATEGORY_ICON: Record<string, IconName> = { chat: 'chat', mahjong: 'tiles', park_walk: 'leaf', smartphone: 'phone', reading: 'book', errand: 'bag' };
export const categoryIcon = (code: string): IconName => CATEGORY_ICON[code] ?? 'compass';

export function ListingCard({ item }: { item: ListingView }) {
  const { t } = useI18n();
  const text = useOrderText();
  return (
    <a class="list-item disc-card" href={hrefFor('listing', item.ref)} data-ref={item.ref} data-testid="listing-card">
      <span class="disc-card-main">
        <span class="disc-card-top">
          <span class="disc-cat">
            <span class="disc-cat-icon">
              <Icon name={categoryIcon(item.category)} size={20} />
            </span>
            <strong>{codeLabel(t, 'category', item.category)}</strong>
          </span>
          <strong class="price-figure">{text.price(item.price_fen)}</strong>
        </span>
        <small class="disc-price-note">{t('vi2b.price.proposed')}</small>
        <small class="disc-meta">
          <Icon name="clock" size={18} />
          <span>
            {text.duration(item.duration_min)} · {text.schedule(item)}
          </span>
        </small>
        <small class="disc-meta">
          <Icon name="pin" size={18} />
          <span>
            {text.area(item)} · {text.place(item.place_type)}
          </span>
        </small>
      </span>
      <span class="chevron">{t('disc.view')} ›</span>
    </a>
  );
}

/** VI-2B (D-VI-2B-2): a first-character avatar from the public name; VI-4: with the persona's portrait if any. */
export function AliasAvatar({ alias, large = false }: { alias: string; large?: boolean }) {
  return (
    <span class={withPortrait(large ? 'm9-avatar large' : 'm9-avatar', alias)} style={portraitStyle(alias)} aria-hidden="true">
      {[...alias][0] ?? ''}
    </span>
  );
}

/**
 * VI-4: the illustrative photograph of an order category (natural aspect ratio, never cropped in the file), with
 * the AI-generated label. Purely decorative context: it names no person and carries no record data.
 */
export function ActivityPhoto({ category, compact = false }: { category: string; compact?: boolean }) {
  const { t } = useI18n();
  const src = ACTIVITY_PHOTOS[category];
  if (!src) return null;
  return (
    <figure class={compact ? 'vi4-activity-photo compact' : 'vi4-activity-photo'} data-testid="activity-photo" data-category={category}>
      <img src={src} alt={t('vi4.photo.activity', { category: codeLabel(t, 'category', category) })} width={762} height={333} loading="lazy" />
      <figcaption>{t('vi4.photo.label')}</figcaption>
    </figure>
  );
}

/**
 * VI-2B (D-VI-2B-3): placeholders while a request is genuinely pending. Plain blocks shaped like the final
 * cards (no text, no price, no link), hidden from assistive technology; the existing loading text is announced
 * instead. No delay is added: they disappear as soon as the answer arrives.
 */
export function DiscoverSkeleton({ rows = 3, detail = false }: { rows?: number; detail?: boolean }) {
  const { t } = useI18n();
  return (
    <div class={detail ? 'skeleton-group detail' : 'skeleton-group'} data-testid="discover-skeleton">
      <p class="visually-hidden" role="status">
        {t('disc.loading')}
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div class="skeleton-card" key={i} aria-hidden="true">
          <span class="skeleton-line wide" />
          <span class="skeleton-line" />
          <span class="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

/** A genuinely disabled future (M05) action: no handler, no link, not focusable as a control. */
export function DisabledFutureAction({ label, note, testId }: { label: string; note: string; testId: string }) {
  return (
    <div class="future-action">
      <button type="button" class="btn" disabled aria-disabled="true" data-testid={testId}>
        {label}
      </button>
      <p class="muted" data-testid={`${testId}-note`}>
        {note}
      </p>
    </div>
  );
}

export function EligibilityBadge({ eligibility }: { eligibility: ProfileView['eligibility'] }) {
  const { t } = useI18n();
  return eligibility === 'simulated_verified' ? (
    <span class="badge ok long" data-eligibility={eligibility}>
      {t('comp.badge')}
    </span>
  ) : (
    <span class="badge warn long" data-eligibility={eligibility}>
      {t('comp.notEligible')}
    </span>
  );
}

export function rateText(t: ReturnType<typeof useI18n>['t'], p: Pick<ProfileView, 'rate_fen'>) {
  return t('comp.rate', { price: t('price.yuan', { yuan: yuanOf(p.rate_fen) }) });
}

export function ProfileCard({ p }: { p: ProfileView }) {
  const { t } = useI18n();
  return (
    <a class="list-item disc-card profile-card" href={hrefFor('companion', p.profile_id)} data-profile={p.profile_id} data-testid="profile-card">
      <AliasAvatar alias={p.display_name} />
      <span class="disc-card-main">
        <span class="disc-card-top">
          <span class="disc-alias">
            <strong data-testid="profile-alias">{p.display_name}</strong>
            {p.eligibility === 'simulated_verified' && (
              <span class="verified-mark">
                <Icon name="check" size={16} />
                {t('vi2b.verified')}
              </span>
            )}
          </span>
          <strong class="price-figure">{t('price.yuan', { yuan: yuanOf(p.rate_fen) })}</strong>
        </span>
        <small class="disc-price-note">{t('vi2b.rate.caption')}</small>
        <small class="disc-headline">{p.headline}</small>
        <span class="chip-list">
          {p.activities.map((a) => (
            <span class="tag-chip" key={a}>
              {codeLabel(t, 'category', a)}
            </span>
          ))}
        </span>
      </span>
      <span class="chevron">{t('disc.view')} ›</span>
    </a>
  );
}

function ChipGroup({ label, values }: { label: string; values: string[] }) {
  return (
    <div class="chip-group">
      <span class="chip-group-label">{label}</span>
      <span class="chip-list">
        {values.map((v) => (
          <span class="tag-chip" key={v}>
            {v}
          </span>
        ))}
      </span>
    </div>
  );
}

/**
 * C05 profile body (requester view and the owner's read-only view share it). VI-2B: a header (initial avatar,
 * alias, eligibility, headline), then `children` (the requester's favourite control, D-VI-2B-4), then the
 * activities, areas and availability as labelled chips, then the reference rate (text unchanged).
 */
export function ProfileBody({ p, children }: { p: ProfileView; children?: ComponentChildren }) {
  const { t } = useI18n();
  return (
    <>
      <div class="profile-head">
        <AliasAvatar alias={p.display_name} large />
        <div class="profile-head-text">
          {/* The vetted public alias; never the persona's private name (refinement a). */}
          <h2 data-testid="profile-alias">{p.display_name}</h2>
          <p>
            <EligibilityBadge eligibility={p.eligibility} />
          </p>
        </div>
      </div>
      <p class="bio">{p.headline}</p>
      {children}
      <ChipGroup label={t('comp.activities')} values={p.activities.map((a) => codeLabel(t, 'category', a))} />
      <ChipGroup label={t('comp.areas')} values={p.service_areas.map((a) => codeLabel(t, 'area', a))} />
      <ChipGroup label={t('comp.availability')} values={p.availability.map((a) => codeLabel(t, 'avail', a))} />
      <p class="profile-rate" data-testid="profile-rate">
        <strong>{rateText(t, p)}</strong>
      </p>
      {p.activities[0] !== undefined && <ActivityPhoto category={p.activities[0]} compact />}
    </>
  );
}

/** Generic "not available" state: never reveals whether a hidden record exists. */
export function DiscoverDenied({ title, body, testId }: { title: string; body: string; testId: string }) {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid={testId}>
      <span class="empty-icon">
        <Icon name="compass" size={28} />
      </span>
      <h2>{title}</h2>
      <p>{body}</p>
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </div>
  );
}
