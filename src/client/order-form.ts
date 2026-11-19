// E02 form state <-> API order fields (M03 T6). Pure helpers, unit-tested. The server
// validates everything again (catalogs, schedule rules, contact guard); nothing here decides
// whether an order is valid, screened or published.
import { DURATIONS, FIXED_EARLIEST_START, FIXED_LATEST_START, START_GRID_MINUTES } from '../domain/orders.ts';

export type FormState = {
  recipientId: string;
  category: string;
  duration: string;
  kind: '' | 'fixed' | 'flexible';
  date: string;
  time: string;
  from: string;
  to: string;
  band: string;
  area: string;
  place: string;
  /** Whole yuan as typed. */
  price: string;
  description: string;
};

export const EMPTY_FORM: FormState = {
  recipientId: '',
  category: '',
  duration: '',
  kind: '',
  date: '',
  time: '',
  from: '',
  to: '',
  band: '',
  area: '',
  place: '',
  price: '',
  description: '',
};

/** Allowed fixed start times (08:00 … 19:30 every 30 minutes), from the domain constants. */
export const START_TIMES: string[] = Array.from(
  { length: (FIXED_LATEST_START - FIXED_EARLIEST_START) / START_GRID_MINUTES + 1 },
  (_, i) => {
    const m = FIXED_EARLIEST_START + i * START_GRID_MINUTES;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  },
);
export const DURATION_CHOICES: readonly number[] = DURATIONS;

/** The order fields as the API returns them (subset used by the form). */
export type OrderFieldsView = {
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
  area_code: string | null;
};

export function formFromOrder(o: OrderFieldsView & { recipient: { id: string } }): FormState {
  const [date = '', time = ''] = (o.fixed_start ?? '').split('T');
  return {
    recipientId: o.recipient.id,
    category: o.category,
    duration: o.duration_min === null ? '' : String(o.duration_min),
    kind: o.schedule_kind ?? '',
    date,
    time,
    from: o.window_from ?? '',
    to: o.window_to ?? '',
    band: o.window_band ?? '',
    area: o.area_code ?? '',
    place: o.place_type ?? '',
    price: o.price_fen === null ? '' : String(o.price_fen / 100),
    description: o.description,
  };
}

/** Yuan text → fen. An unparsable amount is sent as -1 so the server reports the field. */
export function priceFen(price: string): number | null {
  const p = price.trim();
  if (p === '') return null;
  const n = Number(p);
  return Number.isFinite(n) ? Math.round(n * 100) : -1;
}

/** The editable order fields to send (create and PATCH). Schedule fields follow the kind. */
export function payloadFromForm(f: FormState): Record<string, unknown> {
  const fixed = f.kind === 'fixed';
  const flexible = f.kind === 'flexible';
  return {
    ...(f.category ? { category: f.category } : {}),
    description: f.description,
    duration_min: f.duration ? Number(f.duration) : null,
    price_fen: priceFen(f.price),
    schedule_kind: f.kind || null,
    fixed_start: fixed && f.date && f.time ? `${f.date}T${f.time}` : null,
    window_from: flexible && f.from ? f.from : null,
    window_to: flexible && f.to ? f.to : null,
    window_band: flexible && f.band ? f.band : null,
    place_type: f.place || null,
    area_code: f.area || null,
  };
}

/** "¥80" style amount from fen (whole yuan in this demo). */
export function yuan(fen: number): string {
  return String(fen / 100);
}
