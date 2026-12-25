import type { MountMode } from "../stage/mode";
import { ClosetScene } from "./scene";

/** My Wardrobe: the user's own closet as furniture in the studio. Opened by the stage when useStageMode is "closet". */
export const mount: MountMode = (host) => new ClosetScene(host);
