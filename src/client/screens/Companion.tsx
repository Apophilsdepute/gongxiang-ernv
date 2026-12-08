// C05 companion profile (M04 T5; WF_C05; PR-004, 008, 018, 033; OD-M4-7, 8, 9, 12).
// - CompanionProfile: a requester's view of one listed, currently eligible profile, or the
//   owner's own profile in the public shape. Shows only the vetted public alias, never the
//   persona's private name. M05 Batch 3 (T5): "Send a direct request" opens the C05 request form
//   (own actable recipients; the profile's activities, areas and availability; price prefilled
//   with rate × hours). Creation is guarded against uncertain outcomes (B3-IC1).
// - OwnCompanionProfile: the owner's READ-ONLY view (listing status and derived visibility).
//   No edit form exists in M04 (OD-M4-8).
// Both refresh every ~3 s; any 401/403/404 drops the data for good (useLive).
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import type { OwnProfileView, ProfileView } from '../discover.ts';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel } from '../messages.ts';
import { Icon } from '../components/Icon.tsx';
import type { ScreenProps } from '../session.ts';
import { DiscoverDenied, DiscoverSkeleton, ProfileBody } from './discoverViews.tsx';
import { FavoriteToggles } from './Favorites.tsx';
import { PublicReviews } from './Review.tsx';
import { defaultProfilePrice, parseYuan, profileStartTimes } from '../negotiation.ts';
import { DurationPrice, TermsFormShell, UncertainNotice, useCreateFlow } from './negotiationViews.tsx';

export function CompanionProfile({ profileId, refreshSession }: ScreenProps & { profileId: string }) {
  const { t } = useI18n();
  const live = useLive<ProfileView>(`/api/companions/${profileId || '-'}`);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <DiscoverSkeleton rows={1} detail />;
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
        {/* VI-2B (D-VI-2B-4): the favorite hearts sit directly below the profile header. */}
        <ProfileBody p={live.data}>
          <FavoriteToggles profileId={live.data.profile_id} />
        </ProfileBody>
        <p class="muted">{t('price.illustrative')}</p>
      </div>
      {/* M10 (Batch 3): the anonymous public reviews (server-scoped; ≥3 released reviews). */}
      <PublicReviews profileId={live.data.profile_id} />
      <RequestPanel p={live.data} />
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

  if (live.status === null) return <DiscoverSkeleton rows={1} detail />;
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
        <div class="row own-status">
          <span>{t('comp.own.listing')}</span>
          <strong class={p.listing_status === 'listed' ? 'badge ok' : 'badge'} data-listing={p.listing_status}>
            {codeLabel(t, 'listingStatus', p.listing_status)}
          </strong>
        </div>
        <p class="own-visibility" data-visible={String(p.visible_to_requesters)} data-testid="own-profile-visibility">
          <Icon name={p.visible_to_requesters ? 'check' : 'compass'} size={20} />
          <span>{t(p.visible_to_requesters ? 'comp.own.visible' : 'comp.own.hidden')}</span>
        </p>
        <p class="notice-inline callout" data-testid="own-profile-readonly">
          {t('comp.own.readOnly')}
        </p>
      </div>
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </>
  );
}

type ActableRecipient = { id: string; display_name: string; can_act: boolean };

/** C05 direct request (Path B). The server re-validates every choice against the profile. */
function RequestPanel({ p }: { p: ProfileView }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [recipients, setRecipients] = useState<ActableRecipient[] | null>(null);
  const [recipientsFailed, setRecipientsFailed] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [category, setCategory] = useState<string>(p.activities[0] ?? '');
  const [area, setArea] = useState<string>(p.service_areas[0] ?? '');
  const [place, setPlace] = useState('public');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(60);
  const [priceEdited, setPriceEdited] = useState(false);
  const [price, setPrice] = useState(String(defaultProfilePrice(p.rate_fen, 60) / 100));
  useEffect(() => {
    if (!open) return;
    void api.get<ActableRecipient[]>('/api/me/recipients').then((res) => {
      if (res.status !== 200 || !Array.isArray(res.data)) {
        setRecipientsFailed(true);
        return;
      }
      setRecipientsFailed(false);
      const own = res.data.filter((r) => r.can_act);
      setRecipients(own);
      if (own.length > 0) setRecipientId((id) => id || own[0]!.id);
    });
  }, [open]);
  const times = profileStartTimes(p, date, duration);
  const effectivePlace = category === 'park_walk' ? 'public' : place;
  const priceYuan = parseYuan(price);
  const terms = { startLocal: date && time ? `${date}T${time}` : '', durationMin: duration, priceFen: (priceYuan ?? 0) * 100 };
  const flow = useCreateFlow(`/api/companions/${p.profile_id}/proposals`, () =>
    terms.startLocal && recipientId && priceYuan !== null
      ? { origin: 'profile', profileId: p.profile_id, recipientId, category, placeType: effectivePlace, areaCode: area, terms }
      : null,
  );
  if (!open) {
    return (
      <button type="button" class="btn" onClick={() => setOpen(true)} data-testid="profile-request">
        {t('comp.request')}
      </button>
    );
  }
  const onDuration = (d: number) => {
    setDuration(d);
    setTime('');
    if (!priceEdited) setPrice(String(defaultProfilePrice(p.rate_fen, d) / 100));
  };
  return (
    <>
      {flow.uncertain && <UncertainNotice state={flow.uncertain} foundId={flow.foundId} onRefresh={() => void flow.reconcile()} />}
      <TermsFormShell
        title={t('neg.request.title')}
        pending={flow.pending}
        canSubmit={!flow.locked && priceYuan !== null && recipientId !== '' && terms.startLocal !== '' && times.includes(time)}
        error={flow.error}
        onSubmit={() =>
          void flow.submit({
            recipientId,
            category,
            placeType: effectivePlace,
            areaCode: area,
            startLocal: terms.startLocal,
            durationMin: terms.durationMin,
            priceFen: terms.priceFen,
          })
        }
        onCancel={() => setOpen(false)}
        testId="c05-form"
      >
        <label class="field">
          <span>{t('neg.form.servedPerson')}</span>
          <select value={recipientId} onChange={(e) => setRecipientId(e.currentTarget.value)} data-testid="c05-recipient">
            {(recipients ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.display_name}
              </option>
            ))}
          </select>
          {/* F7: say why the form cannot be sent instead of an empty select. */}
          {recipientsFailed && (
            <small class="error" data-testid="c05-recipients-error">
              {t('neg.request.recipientsError')}
            </small>
          )}
          {recipients !== null && recipients.length === 0 && (
            <small class="notice-inline" data-testid="c05-no-recipients">
              {t('neg.request.noRecipients')}
            </small>
          )}
        </label>
        <label class="field">
          <span>{t('neg.form.category')}</span>
          <select value={category} onChange={(e) => setCategory(e.currentTarget.value)} data-testid="c05-category">
            {p.activities.map((a) => (
              <option key={a} value={a}>
                {codeLabel(t, 'category', a)}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span>{t('neg.form.area')}</span>
          <select value={area} onChange={(e) => setArea(e.currentTarget.value)} data-testid="c05-area">
            {p.service_areas.map((a) => (
              <option key={a} value={a}>
                {codeLabel(t, 'area', a)}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span>{t('neg.form.place')}</span>
          <select value={effectivePlace} disabled={category === 'park_walk'} onChange={(e) => setPlace(e.currentTarget.value)} data-testid="c05-place">
            <option value="public">{codeLabel(t, 'place', 'public')}</option>
            <option value="home">{codeLabel(t, 'place', 'home')}</option>
          </select>
        </label>
        <label class="field">
          <span>{t('neg.form.date')}</span>
          <input type="date" value={date} onInput={(e) => (setDate(e.currentTarget.value), setTime(''))} data-testid="c05-date" />
        </label>
        <label class="field">
          <span>{t('neg.form.time')}</span>
          <select value={time} onChange={(e) => setTime(e.currentTarget.value)} data-testid="c05-time">
            <option value="">{t('neg.form.choose')}</option>
            {times.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          {date && times.length === 0 && <small class="muted">{t('neg.form.noTimes')}</small>}
        </label>
        <DurationPrice duration={duration} priceText={price} onDuration={onDuration} onPrice={(y) => (setPriceEdited(true), setPrice(y))} />
      </TermsFormShell>
    </>
  );
}

