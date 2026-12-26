export type MainId = "home" | "wardrobe" | "studio" | "discover" | "profile";
export interface Destination { id: MainId; href: string; label: string }
export const MAIN: Destination[] = [
  { id: "home", href: "/", label: "Home" }, { id: "wardrobe", href: "/wardrobe", label: "Wardrobe" }, { id: "studio", href: "/studio", label: "Studio" },
  { id: "discover", href: "/discover", label: "Discover" }, { id: "profile", href: "/profile", label: "Profile" },
];

/** Routes that show the shared 3D stage behind their controls. */
const STAGE = new Set(["/", "/welcome", "/wardrobe", "/studio", "/body", "/compare", "/photoshoot", "/breakdown"]);
export const usesStage = (path: string) => STAGE.has(path);
/** The three pages around the dressed mannequin. The opening plays on whichever comes first. */
export const isMannequinPage = (path: string) => path === "/" || path === "/wardrobe" || path === "/studio";

/** Which main destination a page belongs to. */
const BELONGS: Record<string, MainId> = {
  "": "home", studio: "studio", body: "studio", compare: "studio", photoshoot: "studio", breakdown: "studio", stylist: "studio",
  wardrobe: "wardrobe", closet: "wardrobe", shop: "wardrobe", pack: "wardrobe",
  discover: "discover", u: "discover", import: "discover",
  profile: "profile", lookbook: "profile", wishlist: "profile", budget: "profile", calendar: "profile", weather: "profile", "style-dna": "profile", settings: "profile", moderation: "profile",
};
export const activeMain = (path: string): MainId | undefined => BELONGS[path.split("/")[1] ?? ""];
