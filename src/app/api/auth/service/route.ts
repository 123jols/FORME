import { z } from "zod";
import { auth } from "@/server/auth";
import { openRoute } from "@/server/http";
import { notFound } from "@/server/security";

/** Google or Apple, when the project has them switched on: answers with the address of their page. */
export const POST = openRoute({ limit: "signIn" }, async ({ request, body, cookies }) => {
  const { service } = await body(z.object({ service: z.enum(["google", "apple"]) }));
  if (!(await auth().services()).includes(service)) throw notFound("That way to sign in is not available here.");
  const r = await auth().startService(request, service);
  cookies.push(...r.cookies);
  return { url: r.url };
});
