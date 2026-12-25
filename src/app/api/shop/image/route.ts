import { guard } from "@/server/security";
import { fetchPicture, openPictureSrc } from "@/server/shop/pictures";

/** Only addresses that this server signed, checked and drawn again as WebP. */
export const GET = guard({ limit: "linkImage" }, async (request) => {
  const image = await fetchPicture(openPictureSrc(new URL(request.url).searchParams), { signal: request.signal });
  return new Response(new Uint8Array(image.bytes), { headers: { "Content-Type": image.mime } });
});
