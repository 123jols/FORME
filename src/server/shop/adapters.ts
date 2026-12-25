/**
 * Official product feeds. None is connected: the documentation of the affiliate programmes of Shopee, Lazada, TikTok Shop and ZALORA is only shown to
 * approved partners, so there is nothing here that could be written truthfully. To add one: read the shop's own documentation, implement
 * ShopAdapter, list it here, describe its keys in .env.example, and make one live call before calling it done.
 */
import type { PageProduct } from "./page";
import type { ShopLink } from "./types";

export interface ShopAdapter {
  shopId: string;
  /** All credentials are present. */ connected(): boolean;
  /** Null: the shop no longer has this product. */ lookUp(link: ShopLink, signal?: AbortSignal): Promise<PageProduct | null>;
}
const ADAPTERS: ShopAdapter[] = [];
export const adapterFor = (shopId: string): ShopAdapter | null => ADAPTERS.find((a) => a.shopId === shopId && a.connected()) ?? null;
