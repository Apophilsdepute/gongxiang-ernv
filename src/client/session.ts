// Shape of the server's session report. The client only displays it; the server decides.
export type SessionInfo = { operator: boolean; actingPersonaId: string | null };

export const GUEST: SessionInfo = { operator: false, actingPersonaId: null };

export type ScreenProps = {
  session: SessionInfo;
  /** Re-read the session from the server (after login, switch, logout or a 401/403). */
  refreshSession: () => Promise<SessionInfo>;
};
