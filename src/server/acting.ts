// Resolves the session's acting persona to a trusted, login-capable account (M02 I4, I7).
// A recipient-only record (e.g. 李奶奶) or unknown id never becomes a principal.
// State is read from the database on every call; nothing is cached in the session.
import type { AccountState } from '../domain/verification.ts';
import type { Store } from '../store/db.ts';
import type { Session } from './session.ts';

export function actingAccount(session: Session, store: Store): (AccountState & { id: string }) | undefined {
  const id = session.actingPersonaId;
  return id ? store.getAccountState(id) : undefined;
}
