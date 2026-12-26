import type { Q } from "../db";

/** The name typed at signup, for an account that has none yet. */
export const nameNew = (q: Q, userId: string | undefined, name: string) =>
  q("update public.profiles set display_name = $2 where user_id = $1 and display_name = ''", [userId ?? "00000000-0000-0000-0000-000000000000", name]);
