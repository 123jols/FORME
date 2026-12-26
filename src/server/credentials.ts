import { z } from "zod";

export const email = z.string().trim().max(254).pipe(z.email());
/** Length matters more than odd characters. The upper bound keeps hashing cheap. */
export const newPassword = z.string().min(10).max(200);
export const credentials = z.object({ email, password: z.string().min(1).max(200) });
export const newCredentials = z.object({ email, password: newPassword, /** What the app calls the person. */ name: z.string().trim().max(60).optional() });
