export interface SessionUser {
  id: string; email: string;
  /** Came through a mail link within the last minutes, so a new password may be set without the old one. */ recovering?: boolean;
}
/** cookies: Set-Cookie values the response must carry. */
export interface AuthResult { user: SessionUser | null; cookies: string[]; /** the person has to open a link in their mail first */ needsConfirmation?: boolean }
export interface AuthAdapter {
  signUp(request: Request, email: string, password: string): Promise<AuthResult>;
  /** user is null when email and password do not match. */
  signIn(request: Request, email: string, password: string): Promise<AuthResult>;
  signOut(request: Request): Promise<string[]>;
  current(request: Request): Promise<AuthResult>;
  checkPassword(user: SessionUser, password: string): Promise<boolean>;
  /** Ends every other session. */
  changePassword(request: Request, user: SessionUser, password: string): Promise<string[]>;
  /** Sends a mail with a link back to /api/auth/confirm. */
  requestReset(request: Request, email: string): Promise<string[]>;
  /** The link in a mail. Only a recovery link opens a session. */
  confirm(request: Request, tokenHash: string, type: "email" | "recovery"): Promise<AuthResult>;
  /** Everything the person owns goes with the account. */
  deleteUser(user: SessionUser): Promise<void>;
}
