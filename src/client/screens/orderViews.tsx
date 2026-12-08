// Shared M03 order views: the API order shape, the generic "no access" state, and small
// display helpers. Everything shown comes from the server; codes are translated here.
import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from '../components/Icon.tsx';
import { useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import { yuan } from '../order-form.ts';

export type OrderView = {
  id: string;
  status: string;
  revision: number;
  recipient: { id: string; display_name: string; relation: string };
  category: string;
  description: string;
  duration_min: number | null;
  price_fen: number | null;
  schedule_kind: 'fixed' | 'flexible' | null;
  fixed_start: string | null;
  window_from: string | null;
  window_to: string | null;
  window_band: string | null;
  place_type: string | null;
  city_code: string;
  area_code: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  can_modify: boolean;
  /** OD-M4-15: server-computed; currently listed to verified companions (never 'viewed by'). */
  discoverable: boolean;
  screening: { outcome: string; rule_ids: string[]; rules_version: string } | null;
  moderation: { state: string; severity: string; reason_code: string | null } | null;
};

/** Generic denied state: never reveals whether a hidden record exists. */
export function OrderDenied() {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid="order-denied">
      <h2>{t('order.denied.title')}</h2>
      <p>{t('order.denied.body')}</p>
      <a class="btn secondary" href="#/orders">
        {t('order.denied.back')}
      </a>
    </div>
  );
}

const STATUS_BADGE: Record<string, string> = {
  published: 'badge ok',
  held: 'badge warn',
  rejected: 'badge warn',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  return (
    <span class={STATUS_BADGE[status] ?? 'badge'} data-status={status}>
      {codeLabel(t, 'orderStatus', status)}
    </span>
  );
}

export function useOrderText() {
  const { t } = useI18n();
  return {
    price: (fen: number | null) => (fen === null ? t('common.notSet') : t('price.yuan', { yuan: yuan(fen) })),
    duration: (min: number | null) => (min === null ? t('common.notSet') : t('duration.minutes', { n: min })),
    schedule: (o: Pick<OrderView, 'schedule_kind' | 'fixed_start' | 'window_from' | 'window_to' | 'window_band'>) => {
      if (o.schedule_kind === 'fixed' && o.fixed_start) {
        const [date, time] = o.fixed_start.split('T');
        return `${codeLabel(t, 'schedule', 'fixed')} · ${t('order.fixedAt', { date: date ?? '', time: time ?? '' })}`;
      }
      if (o.schedule_kind === 'flexible' && o.window_from && o.window_to && o.window_band) {
        return `${codeLabel(t, 'schedule', 'flexible')} · ${t('order.window', {
          from: o.window_from,
          to: o.window_to,
          band: codeLabel(t, 'band', o.window_band),
        })}`;
      }
      return t('common.notSet');
    },
    area: (o: Pick<OrderView, 'city_code' | 'area_code'>) =>
      o.area_code === null ? t('common.notSet') : `${codeLabel(t, 'city', o.city_code)} · ${codeLabel(t, 'area', o.area_code)}`,
    place: (p: string | null) => (p === null ? t('common.notSet') : codeLabel(t, 'place', p)),
  };
}

/** OD-M4-15 indicator. Neutral wording when false; never implies that anyone viewed the order. */
export function DiscoverableBadge({ discoverable }: { discoverable: boolean }) {
  const { t } = useI18n();
  return (
    <span class={discoverable ? 'badge ok long' : 'badge long'} data-discoverable={String(discoverable)} data-testid="order-discoverable">
      {t(discoverable ? 'order.discoverable.yes' : 'order.discoverable.no')}
    </span>
  );
}

/** Triggered screening rules with their bilingual explanations. */
export function RuleList({ ruleIds }: { ruleIds: string[] }) {
  const { t } = useI18n();
  if (ruleIds.length === 0) return null;
  return (
    <ul class="rule-list" data-testid="rules">
      {ruleIds.map((id) => (
        <li key={id} data-rule={id}>
          {codeLabel(t, 'rule', id)}
        </li>
      ))}
    </ul>
  );
}

/**
 * VI-2D: one labelled fact (time, duration, area, place, recipient). Presentation only: the
 * label and the value are the existing server-derived text; the icon is decorative.
 */
export function Fact({ icon, label, children, valueTestId }: { icon: IconName; label: string; children: ComponentChildren; valueTestId?: string }) {
  return (
    <div class="vi2d-fact">
      <Icon name={icon} size={20} />
      <span class="vi2d-fact-text">
        <span class="vi2d-fact-label">{label}</span>
        <strong data-testid={valueTestId}>{children}</strong>
      </span>
    </div>
  );
}
