/** Share to FORME belongs to the service worker, which keeps everything on the device. When it is not running yet, the post ends here: nothing is read or stored, and the page says so. */
const back = (to: string) => new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store" } });
export const POST = () => back("/shop?shared=missed");
export const GET = () => back("/shop");
