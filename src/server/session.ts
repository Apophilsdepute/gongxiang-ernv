// Server-side session store. The browser holds only an opaque random ID;
// operator status and acting persona live here and nowhere else (M00 D3).
// Sessions are in memory: restarting the server logs everyone out.
import { randomBytes } from 'node:crypto';

export type Session = { operator: boolean; actingPersonaId: string | null };

export class SessionStore {
  #sessions = new Map<string, Session>();

  create(init: Partial<Session> = {}): string {
    const id = randomBytes(32).toString('base64url');
    this.#sessions.set(id, { operator: false, actingPersonaId: null, ...init });
    return id;
  }

  get(id: string | undefined): Session | undefined {
    return id === undefined ? undefined : this.#sessions.get(id);
  }

  delete(id: string): void {
    this.#sessions.delete(id);
  }

  /** Used by reset (T6): no session keeps acting as a persona from before the reset. */
  clearActingPersonas(): void {
    for (const s of this.#sessions.values()) s.actingPersonaId = null;
  }
}
