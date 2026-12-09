// Shape of the server's session report. The client only displays it; the server decides.
export type SessionInfo = { operator: boolean; actingPersonaId: string | null; /** AUTH-AUDIENCE-MVP: set only by the audience instance. */ audience?: true };

export const GUEST: SessionInfo = { operator: false, actingPersonaId: null };

export type ScreenProps = {
  session: SessionInfo;
  /** Re-read the session from the server (after login, switch, logout or a 401/403). */
  refreshSession: () => Promise<SessionInfo>;
};
