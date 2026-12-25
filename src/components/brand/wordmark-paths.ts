/* Drawn for FORME: a cap height of 100, 13-unit stems against 5.5-unit hairlines, no serifs.
   The bars of F and E share one height so the word closes on the line it opens with. */
export const letters = {
  F: "M0 0H54V5.5H13V46.5H42V52H13V100H0Z",
  O: "M52-1.5C82-1.5 104 19 104 50S82 101.5 52 101.5 0 81 0 50 22-1.5 52-1.5ZM52 4C29 4 14.5 20 14.5 50S29 96 52 96 89.5 80 89.5 50 75 4 52 4Z",
  R: "M0 0H31C51 0 62 10 62 26.5 62 40.5 53.5 49.8 39.5 52.3L71 100H55.5L25.5 53H13V100H0ZM13 5.5V47.5H29C42 47.5 48 40 48 26.5S42 5.5 29 5.5Z",
  M: "M0 100V0H14L51 76 84.5 0H97V100H84V15.5L48 97H45L5.5 14V100Z",
  E: "M0 0H54V5.5H13V46.5H42V52H13V94.5H57V100H0Z",
} as const;

/** Kerned by eye: O tucks under the arm of F, R's leg closes on M, E is held clear of M's heavy stem. */
export const setting: [keyof typeof letters, number][] = [["F", 0], ["O", 63], ["R", 189], ["M", 273], ["E", 394]];
export const wordmarkBox = { x: 0, y: -1.5, width: 451, height: 103 };

/** The F whose middle bar becomes a breakdown connector: over, then down to the garment. */
export const markPath = "M0 0H50V6H15V42H70V84H64V48H15V100H0Z";
export const markBox = { x: 0, y: 0, width: 70, height: 100 };
