// M10 Batch 3 (PR-024/025; M10_PLAN.md §C.4, §C.6; OD-M10-16): 账户状态 (#/enforcement) and the restriction banner.
// - The viewer's own restrictions in category terms only (kind, reason, start, end, lift basis), from the accepted
//   GET /api/me/enforcement; never a reporter, a signal, a count or the moderator.
// - Each appealable restriction offers the appeal form (the server revalidates; an expired or lifted action stays
//   appealable within its deadline, its reversal is record-only). No OPS screen or bypass is added (Q3).
// - GET /api/me/enforcement carries no `viewer`, so the screen also reads the viewer-bearing
//   GET /api/appeals/eligible: an appeal is offered only once the client identity is established for this
//   account (the M08/M09 generation and viewer binding), never on an unverified identity.
import { Icon } from '../components/Icon.tsx';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeKey, type OwnEnforcement, useM10 } from '../m10.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { AppealForm, AppealState } from './Appeal.tsx';
import { Loading } from './Community.tsx';

const isOwnEnforcement = (d: unknown): d is OwnEnforcement =>
  typeof d === 'object' && d !== null && ((d as OwnEnforcement).status === 'active' || (d as OwnEnforcement).status === 'restricted') && Array.isArray((d as OwnEnforcement).actions);

/** The banner shown while the viewer's account is restricted (category and end time only). */
export function RestrictionBanner({ data }: { data: OwnEnforcement | null }) {
  const { t } = useI18n();
  if (!data || data.status !== 'restricted') return null;
  const active = data.actions.filter((a) => a.active);
  const ends = active.map((a) => a.ends_at).filter((x): x is string => typeof x === 'string');
  const indefinite = active.some((a) => a.ends_at === null);
  const latest = ends.sort().at(-1);
  return (
    <div class="notice warn vi2e-banner" role="status" data-testid="restriction-banner">
      {/* VI-2E: a restrained, static icon; the text and link are unchanged. */}
      <Icon name="shield" size={22} class="vi2e-banner-icon" />
      <strong>{t('m10.enf.banner')}</strong>{' '}
      <span>{indefinite ? t('m10.enf.untilReview') : latest ? t('m10.enf.until', { at: beijingTime(latest) }) : ''}</span>{' '}
      <a href="#/enforcement" data-testid="restriction-banner-link">
        {t('m10.enf.details')}
      </a>
    </div>
  );
}

/** The live own-status read for the banner (null until a valid answer). */
export function useOwnEnforcement(): OwnEnforcement | null {
  const live = useLive<OwnEnforcement>('/api/me/enforcement');
  return live.status === 200 && isOwnEnforcement(live.data) ? live.data : null;
}

export function Enforcement(_: ScreenProps) {
  const { t } = useI18n();
  const live = useLive<OwnEnforcement>('/api/me/enforcement');
  const ident = useM10<{ viewer: string }>('/api/appeals/eligible');
  if (live.status !== 200 || !isOwnEnforcement(live.data)) return <Loading status={live.status === 200 ? 'neutral' : live.status} />;
  if (ident.status !== 200 || !ident.data) return <Loading status={ident.status} />;
  const d = live.data;
  return (
    <>
      <RestrictionBanner data={d} />
      <div class="card" data-testid="enf-status" data-status={d.status}>
        <h2 class="vi2e-card-title">
          <span class="vi2e-icon" aria-hidden="true">
            <Icon name="shield" size={22} />
          </span>
          {t(d.status === 'restricted' ? 'm10.enf.restricted' : 'm10.enf.active')}
        </h2>
        <p class="muted">{t(d.status === 'restricted' ? 'm10.enf.restrictedHint' : 'm10.enf.activeHint')}</p>
        <a href="#/policy" data-testid="enf-policy">
          {t('m10.policy.link')}
        </a>
      </div>
      <div class="card" data-testid="enf-actions">
        <h2>{t('m10.enf.history')}</h2>
        {d.actions.length === 0 && (
          <p class="muted" data-testid="enf-empty">
            {t('m10.enf.none')}
          </p>
        )}
        {d.actions.map((a) => (
          <div class="list-item m10-stack" key={a.id} data-testid="enf-action" data-kind={a.kind} data-active={String(a.active)} data-appealable={String(a.appealable)}>
            <span>
              <strong>
                {t(codeKey('kind', a.kind))} <span class={a.active ? 'badge warn' : 'badge'}>{t(a.active ? 'm10.enf.inEffect' : 'm10.enf.ended')}</span>
              </strong>
              {a.reason_code && <small>{t(codeKey('susp', a.reason_code))}</small>}
              <small class="muted">
                {beijingTime(a.starts_at)} → {a.ends_at ? beijingTime(a.ends_at) : t('m10.enf.noEnd')}
              </small>
              {a.lifted && <small class="muted">{t(codeKey('lift', a.lifted.basis))}</small>}
              {a.appeal_deadline && a.appealable && !a.appeal && <small class="muted">{t('m10.appeal.deadline', { at: beijingTime(a.appeal_deadline) })}</small>}
            </span>
            {a.appeal ? <AppealState appeal={a.appeal} /> : a.appealable ? <AppealForm targetKind="enforcement" targetId={a.id} onFiled={() => undefined} /> : null}
          </div>
        ))}
      </div>
      <a class="btn secondary" href="#/appeals" data-testid="enf-appeals">
        {t('m10.appeal.listTitle')}
      </a>
    </>
  );
}
