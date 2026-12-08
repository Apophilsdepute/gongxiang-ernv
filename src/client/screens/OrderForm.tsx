// E02 发布 / 修改陪伴需求 (WF_E02, M03 T6). A real form over the accepted T4 API:
// - new:  POST /api/orders (draft) → optional POST /submit with the RETURNED id and revision.
//         After the first successful create the form keeps that id, so a retry PATCHes the
//         same draft instead of creating a duplicate.
// - edit: PATCH /api/orders/:id with expectedRevision. Editing a submitted order is always
//         rescreened by the server (it may be held); the UI says so and never predicts it.
// The server validates every field again; the client only collects input and shows the
// server's answer. Unsaved input survives a language switch (no remount, no storage).
// Access is re-checked while the form is open (useLive, ~3 s and on returning to the tab;
// owner review correction): a 401/403/404 drops the order data for the denied state,
// can_modify: false shows the read-only state, and a recipient who is no longer eligible
// disappears from the picker. A refresh never touches the user's working draft (`form`),
// and never moves the revision the draft is based on (stale edits still get 409).
import { useEffect, useRef, useState } from 'preact/hooks';
import { AREA_CODES, MAX_DESCRIPTION_CHARS, ORDER_CATEGORIES, PLACE_TYPES, WINDOW_BANDS } from '../../domain/orders.ts';
import { api } from '../api.ts';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { apiErrorMessage, codeLabel, relationKey } from '../messages.ts';
import { DURATION_CHOICES, EMPTY_FORM, type FormState, formFromOrder, payloadFromForm, START_TIMES } from '../order-form.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { OrderDenied, type OrderView } from './orderViews.tsx';
import { PolicyLink } from './Policy.tsx';

type RecipientItem = { id: string; display_name: string; relation: string; can_act: boolean };
type Saved = { id: string; revision: number; status: string };

function Choice({ selected, label, onClick, disabled, test }: { selected: boolean; label: string; onClick: () => void; disabled?: boolean; test?: string }) {
  return (
    <button type="button" class={selected ? 'choice selected' : 'choice'} aria-pressed={selected} onClick={onClick} disabled={disabled} data-choice={test}>
      {label}
    </button>
  );
}

export function OrderForm({ orderId, refreshSession }: ScreenProps & { orderId: string | null }) {
  const { t } = useI18n();
  const isNew = orderId === null;
  // An empty or malformed id is never sent as typed; it is simply "no access".
  const live = useLive<OrderView | RecipientItem[]>(isNew ? '/api/me/recipients' : `/api/orders/${orderId || '-'}`);
  // Set by a refused write (404 → denied, 401 → no persona); sticky for this screen.
  const [forced, setForced] = useState<'denied' | 'noPersona' | null>(null);
  const initialized = useRef(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const saved = useRef<Saved | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; field: string | null } | null>(null);
  const [draftKept, setDraftKept] = useState(false);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  const recipients = isNew && live.status === 200 && Array.isArray(live.data) ? live.data.filter((r) => r.can_act) : [];
  const order = !isNew && live.status === 200 && live.data && !Array.isArray(live.data) ? live.data : null;

  useEffect(() => {
    if (live.status !== 200 || !live.data) return;
    if (isNew) {
      const ids = recipients.map((r) => r.id);
      // Drop a selection the server no longer allows; pre-select only on the first answer.
      setForm((f) => (f.recipientId !== '' && !ids.includes(f.recipientId) ? { ...f, recipientId: '' } : !initialized.current && ids.length === 1 ? { ...f, recipientId: ids[0]! } : f));
      initialized.current = true;
    } else if (order && !initialized.current) {
      // Only the first answer fills the form; later refreshes update access, never the draft.
      initialized.current = true;
      setForm(formFromOrder(order));
      saved.current = { id: order.id, revision: order.revision, status: order.status };
    }
  }, [live.data]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Shows a server refusal; 401 re-reads the session, 404 becomes the generic denied state. */
  function fail(status: number, data: unknown) {
    if (status === 401) {
      void refreshSession();
      setForced('noPersona');
    } else if (status === 404) {
      setForced('denied');
    } else {
      setError(apiErrorMessage(t, status, data));
    }
  }

  async function save(submit: boolean) {
    if (busy.current) return; // double-click guard
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const fields = payloadFromForm(form);
      let current = saved.current;
      if (current === null) {
        const res = await api.post<OrderView>('/api/orders', { recipientId: form.recipientId, ...fields });
        if (res.status !== 201 || !res.data) return fail(res.status, res.data);
        current = { id: res.data.id, revision: res.data.revision, status: res.data.status };
      } else {
        const res = await api.patch<OrderView>(`/api/orders/${current.id}`, { expectedRevision: current.revision, ...fields });
        if (res.status !== 200 || !res.data) return fail(res.status, res.data);
        current = { id: res.data.id, revision: res.data.revision, status: res.data.status };
      }
      saved.current = current;
      if (submit && current.status === 'draft') {
        const res = await api.post<OrderView>(`/api/orders/${current.id}/submit`, { expectedRevision: current.revision });
        if (res.status !== 200 || !res.data) {
          setDraftKept(true);
          return fail(res.status, res.data);
        }
      }
      location.hash = hrefFor('order', current.id);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const denied = forced === 'denied' || live.status === 403 || live.status === 404;
  const noPersona = forced === 'noPersona' || live.status === 401;
  if (denied) return <OrderDenied />;
  if (!noPersona && live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (!noPersona && (live.status !== 200 || !live.data)) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  // Edit form: wait until the first answer has filled the draft (no empty-form flash).
  if (!noPersona && !isNew && !initialized.current) return <p class="muted">{t('common.loading')}</p>;
  if (noPersona) {
    return (
      <div class="card empty">
        <p>{t('orders.noPersona')}</p>
        <a class="btn secondary" href="#/demo">
          {t('me.none.link')}
        </a>
      </div>
    );
  }
  if (order && !(order.can_modify && ['draft', 'published', 'held'].includes(order.status))) {
    return (
      <div class="card empty" data-testid="order-readonly">
        <p>{t('form.cannotEdit')}</p>
        <a class="btn secondary" href={saved.current ? hrefFor('order', saved.current.id) : '#/orders'}>
          {t('nav.back')}
        </a>
      </div>
    );
  }

  const submitted = saved.current !== null && saved.current.status !== 'draft';
  const invalid = (field: string) => (error?.field === field ? 'field invalid' : 'field');
  const descLength = [...form.description].length;
  const canSend = !pending && form.category !== '' && (isNew ? form.recipientId !== '' || saved.current !== null : true);

  return (
    <form class="order-form" onSubmit={(e) => e.preventDefault()} data-testid="order-form">
      <p class="sim-badge">{t('sim.order')}</p>
      {live.failing && (
        <p class="error" role="status" data-testid="form-offline">
          {t('error.offline')}
        </p>
      )}

      <section class="card vi2d-form-section" data-testid="vi2d-form-what">
        <h2 class="vi2d-step">{t('vi2d.form.what')}</h2>
        <fieldset class="vi2d-fieldset">
          <legend>{t('form.recipient')}</legend>
          {isNew && saved.current === null ? (
            recipients.length === 0 ? (
              <p class="muted" data-testid="no-recipient">
                {t('form.noRecipient')}
              </p>
            ) : (
              <div class="choices">
                {recipients.map((r) => (
                  <Choice
                    key={r.id}
                    test={`recipient-${r.id}`}
                    selected={form.recipientId === r.id}
                    label={`${r.display_name} · ${t(relationKey(r.relation))}`}
                    onClick={() => set('recipientId', r.id)}
                  />
                ))}
              </div>
            )
          ) : (
            <p>
              <strong>{order?.recipient.display_name ?? recipients.find((r) => r.id === form.recipientId)?.display_name}</strong>
            </p>
          )}
        </fieldset>

        <fieldset class="vi2d-fieldset">
          <legend>{t('form.category')}</legend>
          <div class="choices tiles">
            {ORDER_CATEGORIES.map((c) => (
              <Choice key={c} test={`category-${c}`} selected={form.category === c} label={codeLabel(t, 'category', c)} onClick={() => set('category', c)} />
            ))}
          </div>
          {form.category === 'park_walk' && <p class="muted">{t('form.parkWalkHint')}</p>}
        </fieldset>

        <fieldset class="vi2d-fieldset">
          <legend>{t('form.description')}</legend>
          <label class={invalid('description')}>
            <span class="muted">{t('form.counter', { count: descLength, max: MAX_DESCRIPTION_CHARS })}</span>
            <textarea value={form.description} onInput={(e) => set('description', e.currentTarget.value)} aria-label={t('form.description')} maxLength={MAX_DESCRIPTION_CHARS * 2} />
          </label>
          <p class="notice-inline">{t('privacy.description')}</p>
        </fieldset>
      </section>

      <section class="card vi2d-form-section" data-testid="vi2d-form-when">
        <h2 class="vi2d-step">{t('vi2d.form.when')}</h2>
        <fieldset class={`vi2d-fieldset ${error?.field === 'duration_min' ? 'invalid' : ''}`}>
          <legend>{t('form.duration')}</legend>
          <div class="choices">
            {DURATION_CHOICES.map((d) => (
              <Choice key={d} test={`duration-${d}`} selected={form.duration === String(d)} label={t('duration.minutes', { n: d })} onClick={() => set('duration', String(d))} />
            ))}
          </div>
        </fieldset>

        <fieldset class="vi2d-fieldset">
          <legend>{t('form.scheduleKind')}</legend>
          <div class="choices">
            {(['fixed', 'flexible'] as const).map((k) => (
              <Choice key={k} test={`kind-${k}`} selected={form.kind === k} label={codeLabel(t, 'schedule', k)} onClick={() => set('kind', k)} />
            ))}
          </div>
          {form.kind === 'fixed' && (
            <>
              <label class={invalid('fixed_start')}>
                <span>{t('form.date')}</span>
                <input type="date" value={form.date} onInput={(e) => set('date', e.currentTarget.value)} />
              </label>
              <label class={invalid('fixed_start')}>
                <span>{t('form.startTime')}</span>
                <select value={form.time} onChange={(e) => set('time', e.currentTarget.value)}>
                  <option value="">{t('form.choose')}</option>
                  {START_TIMES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {form.kind === 'flexible' && (
            <>
              <label class={invalid('window_from')}>
                <span>{t('form.windowFrom')}</span>
                <input type="date" value={form.from} onInput={(e) => set('from', e.currentTarget.value)} />
              </label>
              <label class={invalid('window_to')}>
                <span>{t('form.windowTo')}</span>
                <input type="date" value={form.to} onInput={(e) => set('to', e.currentTarget.value)} />
              </label>
              <label class={invalid('window_band')}>
                <span>{t('form.band')}</span>
                <select value={form.band} onChange={(e) => set('band', e.currentTarget.value)}>
                  <option value="">{t('form.choose')}</option>
                  {Object.keys(WINDOW_BANDS).map((b) => (
                    <option key={b} value={b}>
                      {codeLabel(t, 'band', b)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </fieldset>

        <fieldset class="vi2d-fieldset">
          <legend>{t('form.area')}</legend>
          <label class={invalid('area_code')}>
            <span class="visually-hidden">{t('form.area')}</span>
            <select value={form.area} onChange={(e) => set('area', e.currentTarget.value)} aria-label={t('form.area')}>
              <option value="">{t('form.choose')}</option>
              {AREA_CODES.map((a) => (
                <option key={a} value={a}>
                  {codeLabel(t, 'city', 'beijing')} · {codeLabel(t, 'area', a)}
                </option>
              ))}
            </select>
          </label>
          <p class="notice-inline">{t('privacy.area')}</p>
        </fieldset>

        <fieldset class={`vi2d-fieldset ${error?.field === 'place_type' ? 'invalid' : ''}`}>
          <legend>{t('form.place')}</legend>
          <div class="choices">
            {PLACE_TYPES.map((p) => (
              <Choice key={p} test={`place-${p}`} selected={form.place === p} label={codeLabel(t, 'place', p)} onClick={() => set('place', p)} />
            ))}
          </div>
        </fieldset>
      </section>

      <section class="card vi2d-form-section" data-testid="vi2d-form-pay">
        <h2 class="vi2d-step">{t('vi2d.form.pay')}</h2>
        <fieldset class="vi2d-fieldset">
          <legend>{t('form.price')}</legend>
          <label class={invalid('price_fen')}>
            <span class="muted">{t('form.priceHint')}</span>
            <input
              type="number"
              inputMode="numeric"
              min={20}
              max={500}
              step={1}
              value={form.price}
              onInput={(e) => set('price', e.currentTarget.value)}
              aria-label={t('form.price')}
            />
          </label>
          <p class="muted">{t('price.illustrative')}</p>
        </fieldset>

        {submitted && <p class="muted">{t('form.rescreenNote')}</p>}
        {draftKept && <p class="muted">{t('form.draftKept')}</p>}
        {error && (
          <p class="error" role="alert" data-testid="form-error">
            {error.message}
          </p>
        )}
        <div class="btn-col form-actions">
          {submitted ? (
            <button type="button" class="btn" onClick={() => save(false)} disabled={!canSend} data-testid="order-save-rescreen">
              {pending ? t('form.saving') : t('form.saveRescreen')}
            </button>
          ) : (
            <>
              <button type="button" class="btn secondary" onClick={() => save(false)} disabled={!canSend} data-testid="order-save-draft">
                {pending ? t('form.saving') : t('form.saveDraft')}
              </button>
              <button type="button" class="btn" onClick={() => save(true)} disabled={!canSend} data-testid="order-submit">
                {pending ? t('form.saving') : t('form.submit')}
              </button>
            </>
          )}
        </div>
      </section>
      {/* M10 (Batch 3): the platform rules. */}
      <PolicyLink />
    </form>
  );
}
