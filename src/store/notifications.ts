// M07 Batch 4 (AUTH-M07-B4 §9): READ-ONLY access to the acting account's own simulated notices.
// The only new backend capability of Batch 4. SELECTs only: no notification, audit or demo_clock
// write. A notice is visible to its addressee ONLY while that account is, now, an eligible party of
// the booking under the same rule the write path uses (store/visits.ts `notifyInTx`): the booking
// companion, the recipient's own account, or the currently authorized requester under the booking's
// ORIGINAL binding (REL_ACTOR) — and only while the account can read the booking at all. A revoked or
// replacement manager, an accountless recipient, the OPS desk and a moderator therefore never get an
// inbox for someone else's booking. Ids, an enum type and a time only; never D3, names or free text.
import type { NotificationRow } from '../domain/visits.ts';
import { REL_ACTOR } from '../domain/visits.ts';
import { bookingViewFor } from './bookings.ts';
import type { Store } from './db.ts';
import { loadVisitCtx } from './visits.ts';

export const NOTIFICATION_LIMIT = 100;
export type NotificationItem = { id: string; booking_id: string; type: NotificationRow['type']; at: string };

export function listOwnNotifications(store: Store, actorId: string, now: Date): NotificationItem[] {
  const actor = store.getAccountState(actorId);
  if (!actor) return [];
  const rows = store.db
    .prepare('SELECT id, booking_id, type, at FROM mock_notifications WHERE account_id = ? ORDER BY at DESC, id ASC')
    .all(actorId) as NotificationItem[];
  const eligible = new Map<string, boolean>();
  const canSee = (bookingId: string): boolean => {
    const known = eligible.get(bookingId);
    if (known !== undefined) return known;
    const c = loadVisitCtx(store, bookingId);
    const party =
      c !== undefined &&
      (c.booking.companion_account_id === actorId || (c.recipientSelfAccountId !== null && c.recipientSelfAccountId === actorId) || REL_ACTOR(actorId, c.facts));
    const ok = party && bookingViewFor(store, actor, bookingId, now) !== undefined;
    eligible.set(bookingId, ok);
    return ok;
  };
  const out: NotificationItem[] = [];
  for (const r of rows) {
    if (out.length >= NOTIFICATION_LIMIT) break;
    if (canSee(r.booking_id)) out.push({ id: r.id, booking_id: r.booking_id, type: r.type, at: r.at });
  }
  return out;
}
