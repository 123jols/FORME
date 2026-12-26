import { describe, expect, it } from "vitest";
import { RUNWAY } from "@/data/runway";
import { completePictures } from "./pictures";

describe("pictures of the runway", () => {
  const all = Object.fromEntries(RUNWAY.map((l) => [l.id, { tall: 1.75, top: 2.02, bottom: -0.12 }]));
  it("are used only when all nine looks have them", () => {
    expect(completePictures(all)).toEqual(all);
    expect(completePictures({})).toBeNull();
    expect(completePictures({ ...all, [RUNWAY[4].id]: undefined })).toBeNull();
    expect(completePictures({ ...all, [RUNWAY[4].id]: { tall: 1.75 } })).toBeNull();
    expect(completePictures(null)).toBeNull();
  });
});
