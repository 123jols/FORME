import type { WardrobeDisplay } from "@/contracts";
import { WARDROBE_DISPLAYS as SCENE_DISPLAYS } from "@/three/wardrobe/displays";
export { SCENE_DISPLAYS };
/** What is really shown: a display the scene cannot draw yet falls back to the page's own list. */
export const shownDisplay = (wanted: WardrobeDisplay, noStage: boolean): WardrobeDisplay => (!noStage && SCENE_DISPLAYS.includes(wanted) ? wanted : "compact");
