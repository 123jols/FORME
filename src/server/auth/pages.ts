/** Pages of the app that a link in a mail, or another service, leads back to. */
export const AFTER = {
  /** Confirmed in the browser that signed up: signed in, signup goes on. */ here: "/profile?link=confirmed",
  /** Confirmed somewhere else: sign in. */ elsewhere: "/profile?link=confirmed",
  recovery: "/profile?link=recovery", expired: "/profile?link=expired", service: "/profile?link=signed-in", serviceFailed: "/profile?link=failed",
} as const;
