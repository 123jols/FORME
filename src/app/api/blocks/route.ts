import { systemTx } from "@/server/db";
import { userRoute } from "@/server/http";

/** Whom I blocked. Read past the policies, because a blocked person is invisible to me everywhere else. */
export const GET = userRoute({}, async ({ user }) => ({
  blocked: await systemTx((q) => q(`select p.user_id as id, p.handle, p.display_name as name, b.created_at as at from public.blocks b join public.profiles p on p.user_id = b.blocked_id
    where b.blocker_id = $1 order by b.created_at desc`, [user.id])),
}));
