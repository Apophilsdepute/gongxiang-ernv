// RW-B2 (AUTH-RW-B2; RW_B2_REPORT.md §0): 我的奖励 (#/rewards; #/rewards-notices opens the 通知 section).
// Overview (spendable points and lifetime growth kept separate, the localized level and its progress, the goal,
// the own referral code, the badge preference and the recent history), the points shop, the coupon wallet with an
// informational suggestion, the wardrobe with neutral placeholders, and the rewards notices with their read state.
// - Reads: identity-bound polls; writes: generation- and viewer-bound (rewards.ts). The server decides everything.
// - Opening the screen runs one generation-bound sync for the current identity (D-RW-B2-3); GET stays pure.
// - No checkout, payment, cash, referral registration or new reward mechanism: coupons are never applied anywhere.
// - VI-3C (AUTH-VI-3C): the approved mascot runtime in a rewards hero, the level ladder, labelled equipped chips and a
//   text-only wardrobe preview. The mascot never wears a cosmetic (no approved wardrobe artwork exists, D-VI-3-2)
//   and is not shown in the wardrobe (D-VI-3C-1). It is decorative, shown only for a confirmed active account, and
//   celebrates only after the server's confirmed 2xx for a shop purchase.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useM9Live } from '../community.ts';
import { usePresentationDataset } from '../demoInfo.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { mutate, newClientMsgId } from '../messaging.ts';
import { beijingDate, write } from '../m10.ts';
import {
  COSMETICS,
  COUPON_VALIDITY_DAYS,
  COUPONS,
  type Coupon,
  endShopAttempt,
  LEVEL_EXCLUSIVES,
  levelLadder,
  levelName,
  levelProgress,
  type RewardsMe,
  type RewardsPage,
  rwErrorKey,
  rwKey,
  setSuggestionsHidden,
  shopAttemptId,
  SLOTS,
  slotOfItem,
  suggestCoupon,
  suggestionsHidden,
  throughSeq,
  wearable,
  yuan,
} from '../rewards.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Mascot } from '../mascot/Mascot.tsx';
import { cosmeticArt, isOverlayable } from '../cosmetics.ts';

/** AUTH-DEMO-POLISH: the empty wardrobe slot symbols (decorative). AUTH-DEMO-FINAL-POLISH: a filled slot shows the
 *  item's illustration instead. */
const SLOT_GLYPH: Record<(typeof SLOTS)[number], string> = { head: '🧢', neck: '🧣', hand: '🌼', shell: '🐚' };
import { Loading } from './Community.tsx';
import { useOwnEnforcement } from './Enforcement.tsx';

type Section = 'overview' | 'shop' | 'wallet' | 'wardrobe' | 'notices';
const SECTIONS: readonly { id: Section; key: MessageKey }[] = [
  { id: 'overview', key: 'rw.sec.overview' },
  { id: 'shop', key: 'rw.sec.shop' },
  { id: 'wallet', key: 'rw.sec.wallet' },
  { id: 'wardrobe', key: 'rw.sec.wardrobe' },
  { id: 'notices', key: 'rw.sec.notices' },
];
/** AUTH-DEMO-FINAL-POLISH: an item's illustration (decorative; its name is always given in text beside it). */
function ItemArt({ item, size = 48 }: { item: string; size?: number }) {
  const src = cosmeticArt(item);
  if (!src) return null;
  return <img class="rw-art" data-testid="rw-art" data-item={item} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" draggable={false} />;
}
const errorOf = (data: unknown) => (data as { error?: unknown } | null)?.error;

/** One write's outcome as a note. A stale answer (another identity) shows nothing of the old screen's data. */
function useNote() {
  const { t } = useI18n();
  const [note, setNote] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  return {
    note,
    clear: () => setNote(null),
    ok: (key: MessageKey, vars?: Record<string, string | number>) => setNote({ text: t(key, vars), kind: 'ok' }),
    fail: (key: MessageKey) => setNote({ text: t(key), kind: 'error' }),
    view: note && (
      <p class={note.kind === 'ok' ? 'notice' : 'error'} role="status" data-testid="rw-note" data-kind={note.kind}>
        {note.text}
      </p>
    ),
  };
}

/**
 * D-VI-3-6: Greeting plays once per identity per page session. Held in memory only (never stored, never sent);
 * a reload forgets it. Later visits in the same session open on Idle.
 */
const greeted = new Set<string>();

/**
 * The rewards hero: the decorative mascot beside the authoritative level name and the equipped items as text.
 * `mascot` is true only for a confirmed active account. `celebration` counts confirmed purchases and equips: each new
 * value plays Celebrate once (then the accepted static ending). Nothing here is drawn onto the character.
 */
function RewardsHero({ me, mascot, celebration }: { me: RewardsMe; mascot: boolean; celebration: number }) {
  const { t, locale } = useI18n();
  const opening = useRef<'greeting' | 'idle' | null>(null);
  if (mascot && opening.current === null) {
    opening.current = greeted.has(me.viewer) ? 'idle' : 'greeting';
    greeted.add(me.viewer);
  }
  const worn = SLOTS.flatMap((slot) => {
    const item = me.equipped[slot];
    return item ? [{ slot, item }] : [];
  });
  return (
    <section class="card vi3-hero" data-testid="vi3-hero" data-mascot={String(mascot)}>
      {mascot &&
        (celebration > 0 ? (
          <Mascot key={`celebrate-${celebration}`} animation="celebrate" mode="once" size={112} class="vi3-hero-mascot" accessories={worn.map((w) => w.item)} />
        ) : (
          <Mascot key="opening" animation={opening.current ?? 'idle'} mode={opening.current === 'greeting' ? 'once' : 'loop'} size={112} class="vi3-hero-mascot" accessories={worn.map((w) => w.item)} />
        ))}
      <div class="vi3-hero-text">
        <small class="muted">{t('vi3.hero.level')}</small>
        <strong class="vi3-hero-level" data-testid="vi3-hero-level">
          {levelName(locale, me.level) ?? '—'}
        </strong>
        <ul class="vi3-chips" aria-label={t('vi3.equipped.title')}>
          {worn.length === 0 ? (
            <li class="vi3-chip muted" data-testid="vi3-equipped-none">
              {t('vi3.equipped.none')}
            </li>
          ) : (
            worn.map((w) => (
              <li key={w.slot} class="vi3-chip" data-testid="vi3-equipped-chip" data-slot={w.slot} data-item={w.item}>
                {t('vi3.equipped.chip', { slot: t(rwKey('slot', w.slot)), item: t(rwKey('item', w.item)) })}
              </li>
            ))
          )}
        </ul>
        <small class="muted" data-testid="vi3-art-pending">
          {t('vi3.art.pending')}
        </small>
      </div>
    </section>
  );
}

/** While the first rewards read is genuinely pending for longer than 400 ms: Walk (decorative), never a delay. */
function RewardsLoading({ status, mascot }: { status: number | 'neutral' | null; mascot: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (status !== null) return;
    const id = setTimeout(() => setSlow(true), 400);
    return () => clearTimeout(id);
  }, [status]);
  return (
    <>
      {status === null && slow && mascot && (
        <div class="vi3-loading" data-testid="vi3-loading-walk">
          <Mascot animation="walk" size={96} />
        </div>
      )}
      <Loading status={status} />
    </>
  );
}

function Overview({ me, onChanged }: { me: RewardsMe; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const presentation = usePresentationDataset();
  const note = useNote();
  const [pending, setPending] = useState(false);
  const [goalDraft, setGoalDraft] = useState<string>(me.settings.goal_item ?? COUPONS[0].item);
  const progress = levelProgress(me.growth, me.next_threshold);
  const nextName = levelName(locale, me.level + 1);

  async function settings(body: Record<string, unknown>, okKey: MessageKey) {
    if (pending) return;
    setPending(true);
    note.clear();
    const r = await write<{ settings: RewardsMe['settings'] }>('PUT', '/api/rewards/settings', { expected_revision: me.settings.revision, ...body });
    setPending(false);
    if (r.kind === 'unavailable') return note.fail('rw.err.session');
    if (r.kind !== 'done') return;
    if (r.status === 200) note.ok(okKey);
    else note.fail(rwErrorKey(r.status, errorOf(r.data)));
    onChanged();
  }

  return (
    <>
      <div class="card rw-summary" data-testid="rw-summary">
        <div class="rw-figures">
          <div class="rw-figure">
            <small class="muted">{t('rw.points')}</small>
            <strong data-testid="rw-balance">{me.balance}</strong>
            <small class="muted">{t('rw.pointsHint')}</small>
          </div>
          <div class="rw-figure">
            <small class="muted">{t('rw.growth')}</small>
            <strong data-testid="rw-growth">{me.growth}</strong>
            <small class="muted">{t('rw.growthHint')}</small>
          </div>
        </div>
      </div>

      <div class="card" data-testid="rw-level" data-level={String(me.level)}>
        <h2>
          <span data-testid="rw-level-name">{levelName(locale, me.level) ?? '—'}</span>
        </h2>
        <div class="rw-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label={t('rw.levelProgress')}>
          <span style={{ width: `${progress.percent}%` }} />
        </div>
        <p class="muted" data-testid="rw-next">
          {progress.remaining === null || nextName === null ? t('rw.levelTop') : t('rw.levelNext', { n: progress.remaining, name: nextName })}
        </p>
        <ol class="vi3-ladder" aria-label={t('vi3.ladder.title')} data-testid="vi3-ladder">
          {levelLadder(locale).map((l) => (
            <li key={l.level} class={l.level === me.level ? 'current' : l.level < me.level ? 'reached' : undefined} data-testid="vi3-ladder-step" data-level={String(l.level)} aria-current={l.level === me.level ? 'step' : undefined}>
              <span>{l.name}</span>
              <small>{t('vi3.ladder.min', { n: l.min })}</small>
            </li>
          ))}
        </ol>
      </div>

      <div class="card" data-testid="rw-goal">
        <h2>{t('rw.goal.title')}</h2>
        {me.goal ? (
          <>
            <p>
              <strong data-testid="rw-goal-item">{t(rwKey('item', me.goal.item))}</strong>{' '}
              <span class="muted" data-testid="rw-goal-progress">
                {t('rw.goal.progress', { have: me.goal.progress, need: me.goal.points })}
              </span>
            </p>
            <div class="rw-bar" role="progressbar" aria-valuemin={0} aria-valuemax={me.goal.points} aria-valuenow={me.goal.progress} aria-label={t('rw.goal.title')}>
              <span style={{ width: `${me.goal.points > 0 ? Math.min(100, Math.floor((me.goal.progress / me.goal.points) * 100)) : 0}%` }} />
            </div>
            <button type="button" class="btn secondary small" data-testid="rw-goal-clear" disabled={pending} onClick={() => void settings({ goal_item: null }, 'rw.goal.cleared')}>
              {t('rw.goal.clear')}
            </button>
          </>
        ) : (
          <p class="muted" data-testid="rw-goal-none">
            {t('rw.goal.none')}
          </p>
        )}
        <div class="m9-inline">
          <select class="rw-select" data-testid="rw-goal-select" aria-label={t('rw.goal.pick')} value={goalDraft} onChange={(e) => setGoalDraft(e.currentTarget.value)}>
            {[...COUPONS, ...COSMETICS].map((i) => (
              <option key={i.item} value={i.item}>
                {t(rwKey('item', i.item))} · {t('rw.pointsN', { n: i.points })}
              </option>
            ))}
          </select>
          <button type="button" class="btn small" data-testid="rw-goal-save" disabled={pending} onClick={() => void settings({ goal_item: goalDraft }, 'rw.goal.saved')}>
            {t('rw.goal.set')}
          </button>
        </div>
      </div>

      <div class="card" data-testid="rw-referral">
        <h2>{t('rw.code.title')}</h2>
        {me.code ? (
          <p>
            <strong class="rw-code" data-testid="rw-code">
              {me.code}
            </strong>
          </p>
        ) : (
          <p class="muted" data-testid="rw-code-none">
            {t('rw.code.none')}
          </p>
        )}
        <p class="muted">
          <small>{t('rw.code.demo')}</small>
        </p>
        {presentation && (
          // S1-b (RW_B1_T0.md §5.4): the referral JOURNEY is presentation-only. A static illustration, not a function.
          <div class="rw-presentation" role="note" data-testid="rw-referral-journey">
            <strong>{t('rwb3.journey.title')}</strong>
            <ol>
              <li>{t('rwb3.journey.s1')}</li>
              <li>{t('rwb3.journey.s2')}</li>
              <li>{t('rwb3.journey.s3')}</li>
            </ol>
            <p class="muted">
              <small>{t('rwb3.journey.note')}</small>
            </p>
          </div>
        )}
      </div>

      <div class="card" data-testid="rw-badge" data-visible={String(me.settings.badge_visible)}>
        <h2>{t('rw.badge.title')}</h2>
        <p class="muted">{t(me.settings.badge_visible ? 'rw.badge.shown' : 'rw.badge.hidden')}</p>
        <p class="muted">
          <small>{t('rw.badge.rules')}</small>
        </p>
        <button
          type="button"
          class="btn secondary small"
          data-testid="rw-badge-toggle"
          disabled={pending}
          onClick={() => void settings({ badge_visible: !me.settings.badge_visible }, me.settings.badge_visible ? 'rw.badge.nowHidden' : 'rw.badge.nowShown')}
        >
          {t(me.settings.badge_visible ? 'rw.badge.hide' : 'rw.badge.show')}
        </button>
      </div>
      {note.view}

      <div class="card" data-testid="rw-history">
        <h2>{t('rw.history')}</h2>
        {me.journal.length === 0 ? (
          <p class="muted" data-testid="rw-history-empty">
            {t('rw.history.empty')}
          </p>
        ) : (
          <ul class="rw-list">
            {me.journal.map((j) => (
              <li key={j.seq} data-testid="rw-entry" data-kind={j.kind}>
                <span>{t(rwKey('kind', j.kind))}</span>
                <strong class={j.points < 0 ? 'rw-minus' : 'rw-plus'}>{j.points > 0 ? `+${j.points}` : j.points}</strong>
                <small class="muted">{beijingTime(j.at)}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function Shop({ me, onChanged, onConfirmed }: { me: RewardsMe; onChanged: () => void; onConfirmed: () => void }) {
  const { t } = useI18n();
  const note = useNote();
  const [pending, setPending] = useState<string | null>(null);
  // One client_id per item attempt, reused only while that attempt's outcome is unknown, so a retry can never buy
  // twice; a definitive answer starts a new attempt next time. Held per identity outside this component (review F3).

  async function buy(item: string) {
    if (pending) return;
    const id = shopAttemptId(item, newClientMsgId);
    setPending(item);
    note.clear();
    const r = await mutate<{ points: number; balance: number }>('/api/rewards/shop', { client_id: id, item });
    setPending(null);
    if (r.kind === 'unavailable') return note.fail('rw.err.session');
    if (r.kind !== 'done') return;
    if (r.status === 0 || r.status === -1) {
      note.fail(rwErrorKey(r.status, null));
      return onChanged(); // the purchase may have committed: show the server's balance
    }
    endShopAttempt(item);
    if (r.status === 200 || r.status === 201) {
      note.ok('rw.shop.bought', { item: t(rwKey('item', item)), n: r.data?.points ?? 0 });
      onConfirmed(); // VI-3C: Celebrate only after the server's confirmed success for this identity
    } else note.fail(rwErrorKey(r.status, errorOf(r.data)));
    onChanged();
  }

  const row = (item: string, points: number, detail: string, owned: boolean) => {
    const short = !owned && me.balance < points;
    return (
      <li key={item} class="rw-row" data-testid="rw-shop-item" data-item={item} data-affordable={String(!short)} data-owned={String(owned)}>
        <ItemArt item={item} size={56} />
        <span class="rw-row-main">
          <strong>{t(rwKey('item', item))}</strong>
          <small class="muted">{detail}</small>
        </span>
        <span class="rw-row-side">
          <small>{t('rw.pointsN', { n: points })}</small>
          {owned ? (
            <span class="badge ok" data-testid="rw-owned">
              {t('rw.shop.owned')}
            </span>
          ) : (
            <button type="button" class="btn small" data-testid="rw-buy" disabled={pending !== null || short} onClick={() => void buy(item)}>
              {pending === item ? t('rw.shop.buying') : short ? t('rw.shop.short') : t('rw.shop.buy')}
            </button>
          )}
        </span>
      </li>
    );
  };

  return (
    <>
      <div class="card">
        <p>
          {t('rw.shop.balance')} <strong data-testid="rw-shop-balance">{me.balance}</strong>
        </p>
        <p class="muted">
          <small>{t('rw.shop.rules')}</small>
        </p>
      </div>
      {note.view}
      <div class="card" data-testid="rw-shop-coupons">
        <h2>{t('rw.shop.coupons')}</h2>
        <ul class="rw-list">
          {COUPONS.map((c) => row(c.item, c.points, t('rw.coupon.terms', { min: yuan(c.min_spend_fen), days: COUPON_VALIDITY_DAYS }), false))}
        </ul>
      </div>
      <div class="card" data-testid="rw-shop-cosmetics">
        <h2>{t('rw.shop.cosmetics')}</h2>
        <ul class="rw-list">
          {COSMETICS.map((c) => row(c.item, c.points, t(rwKey('slot', c.slot)), me.owned.includes(c.item)))}
        </ul>
      </div>
    </>
  );
}

function Wallet({ me }: { me: RewardsMe }) {
  const { t } = useI18n();
  const [hidden, setHidden] = useState(suggestionsHidden());
  const suggestion = suggestCoupon(me.coupons);
  const toggle = (h: boolean) => {
    setSuggestionsHidden(h);
    setHidden(h);
  };
  const label = (c: Coupon) => t('rw.coupon.face', { face: yuan(c.face_fen) });
  return (
    <>
      <div class="card" data-testid="rw-suggest" data-hidden={String(hidden)}>
        <h2>{t('rw.suggest.title')}</h2>
        {hidden ? (
          <p class="muted" data-testid="rw-suggest-off">
            {t('rw.suggest.off')}
          </p>
        ) : suggestion ? (
          <p data-testid="rw-suggest-coupon" data-id={suggestion.id}>
            {t('rw.suggest.body', { coupon: label(suggestion), min: yuan(suggestion.min_spend_fen), date: beijingDate(suggestion.expires_at) })}
          </p>
        ) : (
          <p class="muted" data-testid="rw-suggest-none">
            {t('rw.suggest.none')}
          </p>
        )}
        <p class="muted">
          <small>{t('rw.suggest.info')}</small>
        </p>
        <button type="button" class="btn secondary small" data-testid="rw-suggest-toggle" onClick={() => toggle(!hidden)}>
          {t(hidden ? 'rw.suggest.show' : 'rw.suggest.hide')}
        </button>
      </div>
      <div class="card" data-testid="rw-wallet">
        <h2>{t('rw.wallet.title')}</h2>
        {me.coupons.length === 0 ? (
          <p class="muted" data-testid="rw-wallet-empty">
            {t('rw.wallet.empty')}
          </p>
        ) : (
          <ul class="rw-list">
            {me.coupons.map((c) => (
              <li key={c.id} class="rw-row" data-testid="rw-coupon" data-id={c.id} data-status={c.status}>
                <span class="rw-row-main">
                  <strong>{label(c)}</strong>
                  <small class="muted">{t('rw.coupon.min', { min: yuan(c.min_spend_fen) })}</small>
                  <small class="muted">{t(c.status === 'expired' ? 'rw.coupon.expiredOn' : 'rw.coupon.validUntil', { date: beijingDate(c.expires_at) })}</small>
                </span>
                <span class={c.status === 'expired' ? 'badge warn' : 'badge ok'} data-testid="rw-coupon-status">
                  {t(c.status === 'expired' ? 'rw.coupon.expired' : 'rw.coupon.available')}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p class="muted">
          <small>{t('rw.wallet.noCheckout')}</small>
        </p>
      </div>
    </>
  );
}

function Wardrobe({ me, onChanged, mascot }: { me: RewardsMe; onChanged: () => void; mascot: boolean }) {
  const { t } = useI18n();
  const note = useNote();
  const [pending, setPending] = useState(false);
  // VI-3C: a local, text-only preview of an owned item. It never calls equip and never changes what is worn.
  const [preview, setPreview] = useState<string | null>(null);
  const mine = wearable(me);
  const previewing = preview !== null && mine.includes(preview) ? preview : null;
  async function equip(slot: string, item: string | null) {
    if (pending) return;
    setPending(true);
    note.clear();
    const r = await mutate('/api/rewards/equip', { slot, item });
    setPending(false);
    if (r.kind === 'unavailable') return note.fail('rw.err.session');
    if (r.kind !== 'done') return;
    if (r.status === 200) note.ok(item === null ? 'rw.wear.removed' : 'rw.wear.done');
    else note.fail(rwErrorKey(r.status, errorOf(r.data)));
    onChanged();
  }
  const wornItems = SLOTS.flatMap((slot) => (me.equipped[slot] ? [me.equipped[slot]!] : []));
  const offCharacter = wornItems.filter((i) => !isOverlayable(i));
  return (
    <>
      {/* AUTH-DEMO-FINAL-POLISH (D-VI-3C-1 amended): the artist's original mascot, large, through the approved rig.
          Only what is actually worn is drawn, and only the items that fit without covering the original design. */}
      <section class="card rw-stage" data-testid="rw-stage" data-worn={wornItems.join(',')}>
        {mascot ? (
          <Mascot animation="idle" size={240} class="rw-stage-mascot" accessories={wornItems} />
        ) : null}
        <p class="muted rw-stage-note" data-testid="rw-stage-note">
          <small>{t(offCharacter.length > 0 ? 'rw.stage.offCharacter' : 'rw.stage.note', { items: offCharacter.map((i) => t(rwKey('item', i))).join(t('rw.stage.sep')) })}</small>
        </p>
      </section>
      <div class="card" data-testid="rw-slots">
        <h2>{t('rw.wear.title')}</h2>
        <p class="muted">
          <small>{t('rw.wear.placeholderNote')}</small>
        </p>
        <ul class="rw-slots">
          {SLOTS.map((slot) => {
            const item = me.equipped[slot] ?? null;
            return (
              <li key={slot} class="rw-slot" data-testid="rw-slot" data-slot={slot} data-item={item ?? ''}>
                {item && cosmeticArt(item) ? (
                  <span class="rw-slot-art is-filled">
                    <ItemArt item={item} size={56} />
                  </span>
                ) : (
                  <span class={item ? 'rw-placeholder rw-slot-icon is-filled' : 'rw-placeholder rw-slot-icon'} aria-hidden="true">
                    {SLOT_GLYPH[slot]}
                  </span>
                )}
                <span class="rw-row-main">
                  <small class="muted">{t(rwKey('slot', slot))}</small>
                  <strong>{item ? t(rwKey('item', item)) : t('rw.wear.empty')}</strong>
                </span>
                {item && (
                  <button type="button" class="btn secondary small" data-testid="rw-unequip" disabled={pending} onClick={() => void equip(slot, null)}>
                    {t('rw.wear.remove')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {note.view}
      {previewing && (
        <div class="card vi3-preview" data-testid="vi3-preview" data-item={previewing} role="status">
          <div class="rw-preview-head">
            <ItemArt item={previewing} size={96} />
            <span>
              <span class="badge">{t('vi3.preview.badge')}</span> <strong>{t(rwKey('item', previewing))}</strong>
            </span>
          </div>
          <p class="muted">
            {t(me.equipped[slotOfItem(previewing)!] === previewing ? 'vi3.preview.isWorn' : 'vi3.preview.notWorn', { slot: t(rwKey('slot', slotOfItem(previewing)!)) })}
          </p>
          <p class="muted">
            <small>{t(isOverlayable(previewing) ? 'vi3.preview.onCharacter' : 'vi3.preview.noArt')}</small>
          </p>
          <button type="button" class="btn secondary small" data-testid="vi3-preview-close" onClick={() => setPreview(null)}>
            {t('vi3.preview.close')}
          </button>
        </div>
      )}
      <div class="card" data-testid="rw-owned-list">
        <h2>{t('rw.wear.mine')}</h2>
        {mine.length === 0 ? (
          <p class="muted" data-testid="rw-owned-empty">
            {t('rw.wear.none')}
          </p>
        ) : (
          <ul class="rw-list">
            {mine.map((item) => {
              const slot = slotOfItem(item)!;
              const worn = me.equipped[slot] === item;
              return (
                <li key={item} class="rw-row" data-testid="rw-owned-item" data-item={item} data-worn={String(worn)}>
                  <ItemArt item={item} size={56} />
                  <span class="rw-row-main">
                    <strong>{t(rwKey('item', item))}</strong>
                    <small class="muted">{t(rwKey('slot', slot))}</small>
                  </span>
                  <span class="rw-row-side">
                    <span class="badge" data-testid="vi3-owned-badge">
                      {t('vi3.owned')}
                    </span>
                    <button type="button" class="btn secondary small" data-testid="vi3-preview-open" aria-pressed={previewing === item} onClick={() => setPreview(previewing === item ? null : item)}>
                      {t('vi3.preview.open')}
                    </button>
                    {worn ? (
                      <span class="badge ok">{t('rw.wear.worn')}</span>
                    ) : (
                      <button type="button" class="btn small" data-testid="rw-equip" disabled={pending} onClick={() => void equip(slot, item)}>
                        {t('rw.wear.put')}
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div class="card" data-testid="rw-exclusives">
        <h2>{t('rw.wear.exclusives')}</h2>
        <ul class="rw-list">
          {LEVEL_EXCLUSIVES.map((e) => {
            const open = me.exclusives.includes(e.item);
            return (
              <li key={e.item} class="rw-row" data-testid="rw-exclusive" data-item={e.item} data-unlocked={String(open)}>
                <span class={open ? 'rw-excl-art' : 'rw-excl-art is-locked'}>
                  <ItemArt item={e.item} size={56} />
                </span>
                <span class="rw-row-main">
                  <strong>{t(rwKey('item', e.item))}</strong>
                  <small class="muted">{t(rwKey('slot', e.slot))}</small>
                </span>
                <span class={open ? 'badge ok' : 'badge'}>{open ? t('rw.wear.unlocked') : t('rw.wear.locked', { n: e.min_growth })}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

function Notices({ onRead }: { onRead: () => void }) {
  const { t } = useI18n();
  const [cursor, setCursor] = useState<string | null>(null);
  const live = useM9Live<RewardsPage>(`/api/me/notification-center?category=rewards${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, 'member');
  const note = useNote();
  const [reading, setReading] = useState(false);
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const items = live.data.items;
  const through = throughSeq(items);
  async function readAll() {
    if (through === null || reading) return;
    setReading(true);
    note.clear();
    const r = await mutate<{ unread: number }>('/api/rewards/read', { through_seq: through });
    setReading(false);
    if (r.kind === 'unavailable') return note.fail('rw.err.session');
    if (r.kind === 'done' && r.status !== 200) note.fail(rwErrorKey(r.status, errorOf(r.data)));
    live.reload();
    onRead();
  }
  return (
    <>
      {items.some((i) => !i.read) && through !== null && (
        <button type="button" class="btn secondary small" data-testid="rw-read-all" disabled={reading} onClick={() => void readAll()}>
          {t('m9.n.readAll')}
        </button>
      )}
      {note.view}
      {items.length === 0 ? (
        <div class="card empty" data-testid="rw-notices-empty">
          <p>{t('rw.notices.empty')}</p>
        </div>
      ) : (
        <div class="card" data-testid="rw-notices">
          <ul class="rw-list">
            {items.map((i) => (
              <li key={i.seq} data-testid="rw-notice" data-seq={String(i.seq)} data-read={String(i.read)} data-kind={i.kind}>
                <span>
                  {!i.read && (
                    <span class="tab-badge m9-dot" data-testid="rw-unread" aria-hidden="true" />
                  )}
                  {!i.read && <span class="visually-hidden">{t('m9.n.unread')}</span>}
                  {t(rwKey('kind', i.kind))}
                </span>
                <strong class={i.points < 0 ? 'rw-minus' : 'rw-plus'}>{i.points > 0 ? `+${i.points}` : i.points}</strong>
                <small class="muted">{beijingTime(i.at)}</small>
              </li>
            ))}
          </ul>
          {live.data.next_cursor && (
            <button type="button" class="btn secondary small" data-testid="rw-notices-more" onClick={() => setCursor(live.data!.next_cursor)}>
              {t('rw.notices.older')}
            </button>
          )}
          {cursor && (
            <button type="button" class="btn secondary small" data-testid="rw-notices-newest" onClick={() => setCursor(null)}>
              {t('rw.notices.newest')}
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function Rewards({ session, initial = 'overview' }: ScreenProps & { initial?: Section }) {
  const { t } = useI18n();
  if (!session.actingPersonaId) return <p class="muted" data-testid="rw-sign-in">{t('rw.signIn')}</p>;
  return <MemberRewards initial={initial} />;
}

function MemberRewards({ initial }: { initial: Section }) {
  const { t } = useI18n();
  const live = useM9Live<RewardsMe>('/api/rewards/me', 'member');
  // VI-3B/C: the mascot appears only once the account is confirmed active (never in a restricted presentation).
  const enforcement = useOwnEnforcement();
  const mascot = enforcement?.status === 'active';
  const [celebration, setCelebration] = useState(0);
  const celebrate = () => setCelebration((n) => n + 1);
  const [section, setSection] = useState<Section>(initial);
  const [syncState, setSyncState] = useState<'idle' | 'running' | 'failed'>('idle');
  const [synced, setSynced] = useState(false);
  const started = useRef(false);

  async function sync() {
    setSyncState('running');
    const r = await mutate('/api/rewards/sync', {});
    if (r.kind === 'stale') return; // another identity: this screen is discarded
    const ok = r.kind === 'done' && r.status === 200;
    setSyncState(ok ? 'idle' : 'failed');
    if (ok) setSynced(true);
    live.reload();
  }
  const ready = live.status === 200;
  useEffect(() => {
    // D-RW-B2-3: one sync when the screen opens for this identity (the screen is re-keyed on an identity change).
    // It waits for the first own read, which establishes the viewer a bound write needs.
    if (!ready || started.current) return;
    started.current = true;
    void sync();
  }, [ready]);

  if (live.status !== 200 || !live.data) return <RewardsLoading status={live.status} mascot={mascot} />;
  const me = live.data;
  return (
    <>
      <p class="muted" data-testid="rw-demo">
        <small>{t('rw.demoNote')}</small>
      </p>
      {/* D-VI-3C-1, amended (AUTH-DEMO-FINAL-POLISH): the wardrobe has its own large mascot stage instead of the hero,
          so the one-animated-mascot rule holds. */}
      {section !== 'wardrobe' && <RewardsHero me={me} mascot={mascot} celebration={celebration} />}
      <div class="seg rw-tabs">
        {SECTIONS.map((s) => (
          <button key={s.id} type="button" aria-pressed={section === s.id} class={section === s.id ? 'seg-item active' : 'seg-item'} data-testid={`rw-sec-${s.id}`} onClick={() => setSection(s.id)}>
            {t(s.key)}
            {s.id === 'notices' && me.unread > 0 && (
              <span class="m9-count" data-testid="rw-unread-count">
                {' '}
                {me.unread > 99 ? '99+' : me.unread}
              </span>
            )}
          </button>
        ))}
      </div>
      <div class="btn-row rw-sync">
        <button type="button" class="btn secondary small" data-testid="rw-sync" data-synced={String(synced)} disabled={syncState === 'running'} onClick={() => void sync()}>
          {t(syncState === 'running' ? 'rw.syncing' : 'rw.sync')}
        </button>
        {syncState === 'failed' && (
          <span class="error" role="status" data-testid="rw-sync-failed">
            {t('rw.syncFailed')}
          </span>
        )}
        {live.failing && (
          <span class="error" role="status" data-testid="rw-load-failing">
            {t('common.loadError')}
          </span>
        )}
      </div>
      <section data-testid={`rw-section-${section}`}>
        {section === 'overview' && <Overview me={me} onChanged={live.reload} />}
        {section === 'shop' && <Shop me={me} onChanged={live.reload} onConfirmed={celebrate} />}
        {section === 'wallet' && <Wallet me={me} />}
        {section === 'wardrobe' && <Wardrobe me={me} onChanged={live.reload} mascot={mascot} />}
        {section === 'notices' && <Notices onRead={live.reload} />}
      </section>
      <p class="muted">
        <small>{t('rw.notCash')}</small>
      </p>
    </>
  );
}
