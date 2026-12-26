/** What a link in a mail, or Google or Apple, came back with (?link=..., see src/server/auth/pages.ts), said so that the next step is clear. */
export type LinkStep = "sign-out" | "new-link" | null;
export interface LinkResult { text: string; /** Offered as a button beside the sentence. null: what to do is already on the page. */ step: LinkStep; bad: boolean }

const OVER = "That link has expired or was already used.";
export function linkResult(link: string | null, signedIn: boolean): LinkResult | null {
  switch (link) {
    // While somebody else is signed in the address is confirmed too, and that person stays. So it is not said whose it is.
    case "confirmed": return { text: signedIn ? "The email address is confirmed." : "Your email is confirmed. Sign in to go on.", step: null, bad: false };
    // The page asks for the new password while the link counts. Whoever still sees this came too late.
    case "recovery":
    case "expired": return { text: signedIn ? `${OVER} You are signed in, and you can change your password in Settings.` : `${OVER} Sign in, or ask for a new one.`, step: signedIn ? null : "new-link", bad: true };
    case "other-account": return signedIn
      ? { text: "Somebody else is signed in here, so the link was not used. Sign out first, then open it again.", step: "sign-out", bad: true }
      : { text: "Now open the link in your mail again. If it no longer works, ask for a new one.", step: "new-link", bad: false };
    case "signed-in": return signedIn ? { text: "You are signed in.", step: null, bad: false } : { text: "The sign-in was not finished. Try again, or use your email and password.", step: null, bad: true };
    case "failed": return { text: signedIn ? "That sign-in did not work. You are still signed in as before." : "That sign-in did not work. Try again, or use your email and password.", step: null, bad: true };
    default: return null;
  }
}
