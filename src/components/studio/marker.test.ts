import { expect, test } from "vitest";
import { garmentAt } from "./Marker";

const at = { mannequin: { x: 0, y: 0, width: 100, height: 400 }, coat: { x: 10, y: 50, width: 80, height: 200 }, tee: { x: 25, y: 60, width: 50, height: 100 } };
test("the smaller garment wins where two overlap", () => { expect(garmentAt(at, 50, 100)).toBe("tee"); expect(garmentAt(at, 15, 100)).toBe("coat"); });
test("bare mannequin and empty floor are not garments", () => { expect(garmentAt(at, 50, 380)).toBeNull(); expect(garmentAt({}, 1, 1)).toBeNull(); });
