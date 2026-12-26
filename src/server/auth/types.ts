export interface SessionUser {
  id: string; email: string;
  /** Came through a mail link within the last minutes, so a new password may be set without the old one. */ recovering?: boolean;
  /** Signed in through another service within the last minutes: such an account may have no password to ask for. */ fresh?: boolean;
}
/** cookies: Set-Cookie values the response must carry. */
export interface AuthResult { user: SessionUser | null; cookies: string[]; /** the person has to open a link in their mail first */ needsConfirmation?: boolean;
  /** the account has no password that counts, so a new one must be chosen */ choose?: boolean; /** the link belongs to somebody else than the person signed in here */ other?: boolean }
export type SignInService = "google" | "apple";
export interface AuthAdapter {
  /** Never says whether the address had an account: then its owner gets a mail that says so. `madeId`: only for the server, may name nobody. */
  signUp(request: Request, email: string, password: string, name?: string): Promise<AuthResult & { madeId?: string }>;
  /** Sends the confirmation mail again. Silent about unknown and confirmed addresses. */ resend(request: Request, email: string): Promise<void>;
  /** user is null when email and password do not match. */
  signIn(request: Request, email: string, password: string): Promise<AuthResult>;
  signOut(request: Request): Promise<string[]>;
  current(request: Request): Promise<AuthResult>;
  checkPassword(user: SessionUser, password: string): Promise<boolean>;
  /** Ends every other session. */
  changePassword(request: Request, user: SessionUser, password: string): Promise<string[]>;
  /** Sends a mail with a link back to /api/auth/confirm. */
  requestReset(request: Request, email: string): Promise<string[]>;
  /** The link in a mail. A recovery link opens a session. A confirmation link does so only where `here` agrees: in the browser that signed up.
   *  Anywhere else it could be somebody else's link, and the browser may hold a guest's private data. Only the first confirmation
   *  opens anything, and no link replaces a person who is signed in here. Once two passwords were typed for an
   *  unconfirmed address neither counts, and the link leads to choosing a new one. */
  confirm(request: Request, tokenHash: string, type: "email" | "recovery", here: (email: string) => boolean): Promise<AuthResult>;
  /** Other services that really are switched on. */ services(): Promise<SignInService[]>;
  /** Address of the service's own page. */ startService(request: Request, service: SignInService): Promise<{ url: string; cookies: string[] }>;
  finishService(request: Request, code: string): Promise<AuthResult>;
  /** Everything the person owns goes with the account. */
  deleteUser(user: SessionUser): Promise<void>;
}
