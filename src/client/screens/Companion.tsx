// C05 companion profile (M04 T5; WF_C05; PR-004, 008, 018, 033; OD-M4-7, 8, 9, 12).
// - CompanionProfile: a requester's view of one listed, currently eligible profile, or the
//   owner's own profile in the public shape. Shows only the vetted public alias, never the
//   persona's private name. "Request a booking" is a genuinely disabled M05 placeholder.
// - OwnCompanionProfile: the owner's READ-ONLY view (listing status and derived visibility).
//   No edit form exists in M04 (OD-M4-8).
// Both refresh every ~3 s; any 401/403/404 drops the data for good (useLive).
import { useEffect } from 'preact/hooks';
import type { OwnProfileView, ProfileView } from '../discover.ts';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { DisabledFutureAction, DiscoverDenied, ProfileBody } from './discoverViews.tsx';

export function CompanionProfile({ profileId, refreshSession }: ScreenProps & { profileId: string }) {
  const { t } = useI18n();
  const live = useLive<ProfileView>(`/api/companions/${profileId || '-'}`);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <p class="muted">{t('disc.loading')}</p>;
  if (live.status === 401 || live.status === 403 || live.status === 404 || live.status === 400) {
    return <DiscoverDenied title={t('comp.denied.title')} body={t('comp.denied.body')} testId="profile-denied" />;
  }
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;

  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      <div class="card" data-testid="profile-detail" data-profile={live.data.profile_id}>
        <p class="sim-badge">{t('comp.sim')}</p>
        <ProfileBody p={live.data} />
        <p class="muted">{t('price.illustrative')}</p>
      </div>
      <DisabledFutureAction label={t('comp.request')} note={t('comp.requestNote')} testId="profile-request" />
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </>
  );
}

export function OwnCompanionProfile({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const live = useLive<OwnProfileView>('/api/me/companion-profile');

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <p class="muted">{t('disc.loading')}</p>;
  if (live.status === 401 || live.status === 403 || live.status === 404) {
    return <DiscoverDenied title={t('comp.own.none')} body={t('comp.own.readOnly')} testId="own-profile-none" />;
  }
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const p = live.data;

  return (
    <>
      <div class="card" data-testid="own-profile" data-profile={p.profile_id}>
        <p class="sim-badge">{t('comp.sim')}</p>
        <ProfileBody p={p} />
        <div class="row">
          <span>{t('comp.own.listing')}</span>
          <strong data-listing={p.listing_status}>{codeLabel(t, 'listingStatus', p.listing_status)}</strong>
        </div>
        <p data-visible={String(p.visible_to_requesters)} data-testid="own-profile-visibility">
          {t(p.visible_to_requesters ? 'comp.own.visible' : 'comp.own.hidden')}
        </p>
        <p class="notice-inline" data-testid="own-profile-readonly">
          {t('comp.own.readOnly')}
        </p>
      </div>
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </>
  );
}
