/** Pages of the app that a link in a mail, or another service, leads back to. */
export const AFTER = {
  /** Confirmed in the browser that signed up: signed in, signup goes on. */ here: "/welcome?link=confirmed",
  /** Confirmed somewhere else: sign in. */ elsewhere: "/welcome?link=confirmed",
  recovery: "/welcome?link=recovery", /** Somebody else is signed in here: sign out first, then open the link again. */ other: "/profile?link=other-account", expired: "/welcome?link=expired", service: "/welcome?link=signed-in", serviceFailed: "/welcome?link=failed",
} as const;
