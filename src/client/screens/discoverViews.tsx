// M04 (T5): shared display pieces for C01/C02/C03 and C05. Everything shown comes from the
// server's structured projections; codes are translated here. There is deliberately no
// place to show an order description, a recipient or requester name, or an address: the
// API never sends them (OD-M4-4, AC5) and these views have no field for them.
import { type ListingView, type ProfileView, yuanOf } from '../discover.ts';
import { useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import { hrefFor } from '../router.ts';
import { useOrderText } from './orderViews.tsx';

export function ListingCard({ item }: { item: ListingView }) {
  const { t } = useI18n();
  const text = useOrderText();
  return (
    <a class="list-item" href={hrefFor('listing', item.ref)} data-ref={item.ref} data-testid="listing-card">
      <span>
        <strong>{codeLabel(t, 'category', item.category)}</strong>
        <small>
          {text.area(item)} · {text.place(item.place_type)}
        </small>
        <small>
          {text.duration(item.duration_min)} · {text.schedule(item)}
        </small>
        <small>{item.price_fen === null ? t('common.notSet') : t('disc.price', { price: text.price(item.price_fen) })}</small>
      </span>
      <span class="chevron">{t('disc.view')} ›</span>
    </a>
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
    <a class="list-item" href={hrefFor('companion', p.profile_id)} data-profile={p.profile_id} data-testid="profile-card">
      <span>
        <strong data-testid="profile-alias">{p.display_name}</strong>
        <small>{p.headline}</small>
        <small>{p.activities.map((a) => codeLabel(t, 'category', a)).join(' · ')}</small>
        <small>{rateText(t, p)}</small>
      </span>
      <span class="chevron">{t('disc.view')} ›</span>
    </a>
  );
}

/** C05 profile body (requester view and the owner's read-only view share it). */
export function ProfileBody({ p }: { p: ProfileView }) {
  const { t } = useI18n();
  return (
    <>
      {/* The vetted public alias; never the persona's private name (refinement a). */}
      <h2 data-testid="profile-alias">{p.display_name}</h2>
      <p>
        <EligibilityBadge eligibility={p.eligibility} />
      </p>
      <p class="bio">{p.headline}</p>
      <div class="row wrap">
        <span>{t('comp.activities')}</span>
        <strong>{p.activities.map((a) => codeLabel(t, 'category', a)).join(' · ')}</strong>
      </div>
      <div class="row wrap">
        <span>{t('comp.areas')}</span>
        <strong>{p.service_areas.map((a) => codeLabel(t, 'area', a)).join(' · ')}</strong>
      </div>
      <div class="row wrap">
        <span>{t('comp.availability')}</span>
        <strong>{p.availability.map((a) => codeLabel(t, 'avail', a)).join(' · ')}</strong>
      </div>
      <p data-testid="profile-rate">
        <strong>{rateText(t, p)}</strong>
      </p>
    </>
  );
}

/** Generic "not available" state: never reveals whether a hidden record exists. */
export function DiscoverDenied({ title, body, testId }: { title: string; body: string; testId: string }) {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid={testId}>
      <h2>{title}</h2>
      <p>{body}</p>
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </div>
  );
}
