// E02 发布 / 修改陪伴需求 (WF_E02, M03 T6). A real form over the accepted T4 API:
// - new:  POST /api/orders (draft) → optional POST /submit with the RETURNED id and revision.
//         After the first successful create the form keeps that id, so a retry PATCHes the
//         same draft instead of creating a duplicate.
// - edit: PATCH /api/orders/:id with expectedRevision. Editing a submitted order is always
//         rescreened by the server (it may be held); the UI says so and never predicts it.
// The server validates every field again; the client only collects input and shows the
// server's answer. Unsaved input survives a language switch (no remount, no storage).
import { useEffect, useRef, useState } from 'preact/hooks';
import { AREA_CODES, MAX_DESCRIPTION_CHARS, ORDER_CATEGORIES, PLACE_TYPES, WINDOW_BANDS } from '../../domain/orders.ts';
import { api } from '../api.ts';
import { useI18n } from '../i18n.ts';
import { apiErrorMessage, codeLabel, relationKey } from '../messages.ts';
import { DURATION_CHOICES, EMPTY_FORM, type FormState, formFromOrder, payloadFromForm, START_TIMES } from '../order-form.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { OrderDenied, type OrderView } from './orderViews.tsx';

type RecipientItem = { id: string; display_name: string; relation: string; can_act: boolean };
type Saved = { id: string; revision: number; status: string };
type LoadState = 'loading' | 'ready' | 'denied' | 'noPersona' | 'readonly' | 'error';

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
  const [load, setLoad] = useState<LoadState>('loading');
  const [recipients, setRecipients] = useState<RecipientItem[]>([]);
  const [editRecipient, setEditRecipient] = useState<OrderView['recipient'] | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const saved = useRef<Saved | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; field: string | null } | null>(null);
  const [draftKept, setDraftKept] = useState(false);

  useEffect(() => {
    if (isNew) {
      api.get<RecipientItem[]>('/api/me/recipients').then((res) => {
        if (res.status === 401) return setLoad('noPersona');
        if (res.status !== 200 || !res.data) return setLoad('error');
        const eligible = res.data.filter((r) => r.can_act);
        setRecipients(eligible);
        if (eligible.length === 1) setForm((f) => ({ ...f, recipientId: eligible[0]!.id }));
        setLoad('ready');
      });
      return;
    }
    if (!orderId) return setLoad('denied');
    api.get<OrderView>(`/api/orders/${orderId}`).then((res) => {
      if (res.status === 401) return setLoad('noPersona');
      if (res.status === 404) return setLoad('denied');
      if (res.status !== 200 || !res.data) return setLoad('error');
      const o = res.data;
      setEditRecipient(o.recipient);
      setForm(formFromOrder(o));
      saved.current = { id: o.id, revision: o.revision, status: o.status };
      setLoad(o.can_modify && ['draft', 'published', 'held'].includes(o.status) ? 'ready' : 'readonly');
    });
  }, []);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  /** Shows a server refusal; 401 re-reads the session, 404 becomes the generic denied state. */
  function fail(status: number, data: unknown) {
    if (status === 401) {
      void refreshSession();
      setLoad('noPersona');
    } else if (status === 404) {
      setLoad('denied');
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

  if (load === 'loading') return <p class="muted">{t('common.loading')}</p>;
  if (load === 'denied') return <OrderDenied />;
  if (load === 'error') return <p class="error">{t('common.loadError')}</p>;
  if (load === 'noPersona') {
    return (
      <div class="card empty">
        <p>{t('orders.noPersona')}</p>
        <a class="btn secondary" href="#/demo">
          {t('me.none.link')}
        </a>
      </div>
    );
  }
  if (load === 'readonly') {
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

      <fieldset class="card">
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
            <strong>{editRecipient?.display_name ?? recipients.find((r) => r.id === form.recipientId)?.display_name}</strong>
          </p>
        )}
      </fieldset>

      <fieldset class="card">
        <legend>{t('form.category')}</legend>
        <div class="choices tiles">
          {ORDER_CATEGORIES.map((c) => (
            <Choice key={c} test={`category-${c}`} selected={form.category === c} label={codeLabel(t, 'category', c)} onClick={() => set('category', c)} />
          ))}
        </div>
        {form.category === 'park_walk' && <p class="muted">{t('form.parkWalkHint')}</p>}
      </fieldset>

      <fieldset class={`card ${error?.field === 'duration_min' ? 'invalid' : ''}`}>
        <legend>{t('form.duration')}</legend>
        <div class="choices">
          {DURATION_CHOICES.map((d) => (
            <Choice key={d} test={`duration-${d}`} selected={form.duration === String(d)} label={t('duration.minutes', { n: d })} onClick={() => set('duration', String(d))} />
          ))}
        </div>
      </fieldset>

      <fieldset class="card">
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

      <fieldset class="card">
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

      <fieldset class={`card ${error?.field === 'place_type' ? 'invalid' : ''}`}>
        <legend>{t('form.place')}</legend>
        <div class="choices">
          {PLACE_TYPES.map((p) => (
            <Choice key={p} test={`place-${p}`} selected={form.place === p} label={codeLabel(t, 'place', p)} onClick={() => set('place', p)} />
          ))}
        </div>
      </fieldset>

      <fieldset class="card">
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

      <fieldset class="card">
        <legend>{t('form.description')}</legend>
        <label class={invalid('description')}>
          <span class="muted">{t('form.counter', { count: descLength, max: MAX_DESCRIPTION_CHARS })}</span>
          <textarea value={form.description} onInput={(e) => set('description', e.currentTarget.value)} aria-label={t('form.description')} maxLength={MAX_DESCRIPTION_CHARS * 2} />
        </label>
        <p class="notice-inline">{t('privacy.description')}</p>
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
    </form>
  );
}
