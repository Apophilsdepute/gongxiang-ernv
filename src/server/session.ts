// Server-side session store. The browser holds only an opaque random ID;
// operator status and acting persona live here and nowhere else (M00 D3).
// Sessions are in memory: restarting the server logs everyone out.
//
// M08 Batch 3 (AUTH-M08-B3-T0-DECISIONS, Proposal S + Option B): every store-created session carries a
// private AUTHORIZATION GENERATION. `actingPersonaId` is an accessor whose setter advances the generation
// on every assignment (switching, re-selecting the same persona, clearing it, reset, the OPS confirmation
// and visit-consent contexts), so every existing identity mutation advances it without any change to the
// handlers. A failed switch performs no assignment and advances nothing. Login and logout replace the
// session object (a new instance with its own random instance id), so an old session's token can never
// match a new one. The public `Session` type is unchanged.
import { randomBytes } from 'node:crypto';

export type Session = { operator: boolean; actingPersonaId: string | null };

type Meta = { instance: string; generation: number };

/** Opaque generation token: `<random instance id>.<counter>`; never the cookie value or any secret. */
export const GENERATION_TOKEN_RE = /^[0-9a-f]{16}\.(0|[1-9][0-9]{0,8})$/;

export class SessionStore {
  #sessions = new Map<string, Session>();
  #meta = new WeakMap<Session, Meta>();

  create(init: Partial<Session> = {}): string {
    const id = randomBytes(32).toString('base64url');
    this.#sessions.set(id, this.#make({ operator: false, actingPersonaId: null, ...init }));
    return id;
  }

  /** A session object whose `actingPersonaId` assignments advance its private generation. */
  #make(init: Session): Session {
    const meta: Meta = { instance: randomBytes(8).toString('hex'), generation: 0 };
    let acting = init.actingPersonaId;
    const session = { operator: init.operator } as Session;
    Object.defineProperty(session, 'actingPersonaId', {
      enumerable: true,
      get: () => acting,
      set: (v: string | null) => {
        acting = v;
        meta.generation += 1;
      },
    });
    this.#meta.set(session, meta);
    return session;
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

  /**
   * The session's current generation token, or null for an object this store did not create (never
   * a match). It distinguishes different sessions (instance id) and successive identities (counter).
   */
  generationToken(session: Session): string | null {
    const m = this.#meta.get(session);
    return m ? `${m.instance}.${m.generation}` : null;
  }
}
