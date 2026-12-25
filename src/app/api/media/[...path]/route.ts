import { backendMode } from "@/server/config";
import { guard, isStorageKey, notFound, verifySignedPath } from "@/server/security";
import { storage } from "@/server/storage";

/** Local storage only: Supabase serves its own signed links. The signature is the permission. */
export const GET = guard<{ params: Promise<{ path: string[] }> }>({}, async (request, { params }) => {
  const url = request.url, key = (await params).path.join("/");
  if (backendMode() !== "local" || !isStorageKey(key) || !verifySignedPath(url)) throw notFound();
  const bytes = await storage().read(key);
  if (!bytes) throw notFound();
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": key.endsWith(".webp") ? "image/webp" : "application/octet-stream", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin", "Cache-Control": "private, max-age=300",
  } });
});
