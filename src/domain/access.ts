// Pure authorization rules. The server must call these; hiding UI is never enough.
import { PERSONAS } from './personas.ts';

export type OperatorFlag = { operator: boolean } | null;
export type ActingSession = { actingPersonaId: string | null } | null;

/** Operator actions need a server-set operator flag AND DEMO_MODE on (M00 D3). */
export function canOperate(session: OperatorFlag, config: { demoMode: boolean }): boolean {
  return config.demoMode && session?.operator === true;
}

/** Only fixture personas with an app account can be switched to. */
export function canSwitchTo(personaId: string): boolean {
  return PERSONAS.some((p) => p.id === personaId && p.switchable);
}

/** A bio may be edited only by the persona the session is acting as. */
export function canEditBio(session: ActingSession, personaId: string): boolean {
  return session?.actingPersonaId != null && session.actingPersonaId === personaId;
}
