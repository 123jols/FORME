// Contact sheet of the brand drawings: node src/components/brand/preview.mts <out.png>
import sharp from "sharp";
import { letters, markPath, setting } from "./wordmark-paths.ts";
import { iconPaths } from "./icon-paths.ts";
const word = (fill: string) => setting.map(([l, x]) => `<path d="${letters[l]}" transform="translate(${x} 0)" fill="${fill}" fill-rule="evenodd"/>`).join("");
const icons = Object.values(iconPaths).map((d, i) => `<g transform="translate(${60 + (i % 9) * 108} ${520 + Math.floor(i / 9) * 90}) scale(3)"><path d="${d}" fill="none" stroke="#151515" stroke-width="1.25" stroke-linecap="square"/></g>`).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="800"><rect width="1050" height="800" fill="#f7f6f2"/>
<g transform="translate(60 60) scale(1.6)">${word("#151515")}</g><g transform="translate(60 290) scale(.16)">${word("#151515")}</g>
<g transform="translate(860 60) scale(1.6)"><path d="${markPath}"/></g><g transform="translate(60 350)"><rect width="110" height="110" fill="#0e0e0f"/><path d="${markPath}" fill="#f7f6f2" transform="translate(39 29) scale(.52)"/></g>${icons}</svg>`;
await sharp(Buffer.from(svg)).png().toFile(process.argv[2]);
