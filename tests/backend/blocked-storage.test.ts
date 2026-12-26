import { expect, it, vi } from "vitest";

/** Private browsing: IndexedDB refuses. That is no sign of another person, so accounts work and the page never loads again by itself. */
it("signs up and stays signed in where storage is blocked", async () => {
  let reloads = 0;
  const calls: string[] = [];
  for (const [k, v] of Object.entries({
    indexedDB: { open: () => { throw new DOMException("denied", "SecurityError"); } }, BroadcastChannel: undefined, document: { addEventListener() {}, visibilityState: "visible" },
    window: { addEventListener() {}, location: { reload: () => { reloads++; } } },
    fetch: async (u: string) => { calls.push(u); return Response.json(u === "/api/auth/session" ? { available: true, services: [], user: { id: "u1", email: "a@example.com", name: "", moderator: false } } : { needsConfirmation: true }); },
  })) vi.stubGlobal(k, v);
  try {
    const sync = await import("@/lib/sync");
    sync.startAccount();
    await vi.waitFor(() => expect(sync.useAccount.getState()).toMatchObject({ status: "signed-in", user: { id: "u1" }, sync: "failed" }));
    expect(await sync.signUp("b@example.com", "a long password")).toEqual({ needsConfirmation: true });
    expect(calls).toContain("/api/auth/sign-up");
    expect(calls).not.toContain("/api/sync");
    expect(reloads).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});
