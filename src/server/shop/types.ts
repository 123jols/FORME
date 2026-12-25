/** What the shop routes answer. Types only, so a component may import them. */

/** link: read from the address itself. page: stated by the shop on the product page. */
export type ShopSource = "link" | "page";
/** marketplace: we never open its pages. Everything else is read when the shop's robots.txt allows it. */
export interface ShopName { id: string; name: string; marketplace: boolean }
export interface ShopLink {
  /** Without tracking. Keep this one for ever; "Open original shop" opens it in a new tab. */ url: string;
  shop: ShopName;
  /** Read from the address, when it contains them. */ productId?: string; variantId?: string; name?: string;
}
/** A picture on the shop's page. `src` is on this site and works for an hour: fetch it, store the blob, forget the address. */
export interface ShopPicture { src: string; variant?: string }
export interface ShopVariant { id: string; name: string; color?: string; size?: string; price?: number; available?: boolean; picture?: ShopPicture }
export interface ShopProduct {
  title?: string; brand?: string; description?: string; productId?: string; color?: string; material?: string;
  /** `from`: the lowest of several prices. No currency means that the page did not say. */ price?: { amount: number; currency?: string; from: boolean };
  available?: boolean; pictures: ShopPicture[]; variants: ShopVariant[];
}
export type ProductField = Exclude<keyof ShopProduct, "pictures" | "variants"> | "pictures" | "variants";

/** POST /api/shop/link { text }: the link, or whatever a shopping app put on the clipboard around it. */
export type ShopLinkAnswer =
  | { result: "not-a-link" }
  /** Shop recognised, but there is no permitted way to read its products. Link kept, go on with a screenshot. */ | { result: "not-connected"; link: ShopLink }
  | { result: "read"; link: ShopLink; product: ShopProduct; sources: Partial<Record<ProductField, ShopSource>>; /** ISO time */ readAt: string }
  /** none: no product data on the page. refused: login, challenge or an error. robots: the shop asks programs to stay away. unreachable: no answer. */
  | { result: "no-data"; link: ShopLink; why: "none" | "refused" | "robots" | "unreachable" }
  | { result: "gone"; link: ShopLink };

/** POST /api/import/pinterest { url }. For the person's own use; nothing of it is published. */
export interface PinAnswer {
  id: string; url: string; creator: string | null; creatorUrl: string | null; title: string | null;
  /** 236 pixels wide, so always offer a screenshot as well. */ picture: (ShopPicture & { width: number; height: number }) | null;
}
