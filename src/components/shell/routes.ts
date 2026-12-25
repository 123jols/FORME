export type MainId = "studio" | "discover" | "lookbook" | "profile";
export interface Destination { id: MainId; href: string; label: string }
export const MAIN: Destination[] = [
  { id: "studio", href: "/", label: "Studio" }, { id: "discover", href: "/discover", label: "Discover" },
  { id: "lookbook", href: "/lookbook", label: "Lookbook" }, { id: "profile", href: "/profile", label: "Profile" },
];

/** Routes that show the shared 3D stage behind their controls. */
const STAGE = new Set(["/", "/body", "/compare", "/photoshoot", "/breakdown"]);
export const usesStage = (path: string) => STAGE.has(path);

/** Which main destination a page belongs to. The wardrobe is the studio. */
const HOME: Record<string, MainId> = {
  "": "studio", body: "studio", compare: "studio", photoshoot: "studio", breakdown: "studio", import: "studio", stylist: "studio",
  wardrobe: "studio", closet: "studio", shop: "studio", wishlist: "studio", pack: "studio", budget: "studio",
  discover: "discover", u: "discover", lookbook: "lookbook", calendar: "lookbook", weather: "lookbook",
  profile: "profile", "style-dna": "profile", settings: "profile", moderation: "profile",
};
export const activeMain = (path: string): MainId | undefined => HOME[path.split("/")[1] ?? ""];
