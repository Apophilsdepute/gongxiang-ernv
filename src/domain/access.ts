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

/** Maximum persona bio length, in characters (emoji count as one). Shared by client and server. */
export const MAX_BIO_CHARS = 200;

export function isValidBio(bio: unknown): bio is string {
  return typeof bio === 'string' && [...bio].length <= MAX_BIO_CHARS;
}

/** Word the operator must type to confirm a demo reset, per interface language. */
export const RESET_CONFIRM_WORDS = { 'zh-CN': '重置', en: 'RESET' } as const;

export function isResetConfirmWord(text: unknown): boolean {
  return Object.values(RESET_CONFIRM_WORDS).some((w) => w === text);
}
