/** Upload adds to the rack. A press on the rack wears. Judged by the picture of the mannequin, not by the state of the page. */
import { expect, test } from "@playwright/test";
import { category, changed, drawn, JEANS, open, OUT, parts, person, pieces, press, SHIRT, tapPiece, upload } from "./rack";

export function flow(tag: string) {
  test("upload a shirt and jeans, press them, and wear both", async ({ page }) => {
    const errors = await open(page);
    // The jacket would hide most of the shirt.
    if (await page.getByTestId("rack-uncover").count()) await page.getByTestId("rack-uncover").first().click();
    const start = await person(page, `${tag}-1-start`), clothes = await drawn(page);
    const shirt = await upload(page, SHIRT), added = await person(page, `${tag}-2-shirt-uploaded`);
    expect(await changed(start, added), "uploading does not dress the mannequin").toBeLessThan(0.01); expect(await drawn(page)).toEqual(clothes);
    await tapPiece(page, shirt);
    await expect.poll(() => drawn(page), { timeout: 20_000, message: "one press wears the shirt" }).toContain(`photo-${shirt}`);
    const dressed = await person(page, `${tag}-3-shirt-worn`), up = await parts(added, dressed);
    expect(up.upper, "the shirt is seen on the mannequin").toBeGreaterThan(0.08); expect(up.lower, "the trousers stay").toBeLessThan(0.05);
    await expect(page.getByTestId("rack-wear"), "no Wear button").toHaveCount(0); await expect(page.getByRole("dialog"), "no dialog").toHaveCount(0);

    await category(page, "pants"); expect(await changed(dressed, await person(page)), "a category changes only the rack").toBeLessThan(0.01);
    const jeans = await upload(page, JEANS), before = await person(page, `${tag}-4-jeans-uploaded`); expect(await changed(dressed, before)).toBeLessThan(0.01);
    await tapPiece(page, jeans);
    await expect.poll(() => drawn(page), { timeout: 20_000, message: "one press wears the jeans" }).toContain(`photo-${jeans}`);
    const both = await person(page, `${tag}-5-jeans-worn`), low = await parts(before, both);
    expect(await drawn(page), "the shirt stays on").toContain(`photo-${shirt}`); expect(low.lower, "the jeans are seen").toBeGreaterThan(0.05); expect(low.upper, "the shirt looks the same").toBeLessThan(0.05);

    // Undo goes back one press at a time.
    await page.getByTestId("undo").click(); await expect.poll(() => drawn(page)).not.toContain(`photo-${jeans}`);
    expect(await changed(before, await person(page, `${tag}-6-undo`)), "undo shows the outfit before").toBeLessThan(0.01);
    await tapPiece(page, jeans); await expect.poll(() => drawn(page)).toContain(`photo-${jeans}`); await person(page); await page.waitForTimeout(800);

    await page.reload(); await expect(page.getByTestId("stage")).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
    await expect.poll(() => drawn(page), { timeout: 30_000, message: "worn after a refresh" }).toEqual(expect.arrayContaining([`photo-${shirt}`, `photo-${jeans}`]));
    await expect(page.getByTestId(`rack-piece-${jeans}`), "on the rack after a refresh").toHaveCount(1); await person(page, `${tag}-7-refreshed`);

    // Taking off and putting on again.
    await page.getByTestId("rack-take-off").click(); await expect.poll(() => drawn(page)).not.toContain(`photo-${jeans}`); await person(page, `${tag}-8-taken-off`);
    await page.getByTestId("undo").click(); await expect.poll(() => drawn(page)).toContain(`photo-${jeans}`);
    expect(errors).toEqual([]);
  });

  test("a swipe only browses, and one press replaces one piece", async ({ page }) => {
    await open(page);
    if (await page.getByTestId("rack-uncover").count()) await page.getByTestId("rack-uncover").first().click();
    await page.goto("/wardrobe?test=1");
    await page.getByRole("dialog").getByRole("button", { name: /add/i }).first().click(); await page.keyboard.press("Escape");
    await expect.poll(() => pieces(page).count(), { timeout: 20_000 }).toBeGreaterThan(2); await page.waitForTimeout(2500);
    const start = await person(page), worn = await drawn(page), name = await page.getByTestId("rack-name").innerText(), b = (await pieces(page).first().boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (tag === "phone") {
      const c = await page.context().newCDPSession(page), at = (px: number) => [{ x: px, y }];
      await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(x) });
      for (let i = 1; i <= 10; i++) { await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x - i * 14) }); await page.waitForTimeout(16); }
      await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 260, y, { steps: 14 }); await page.mouse.up(); }
    await expect(page.getByTestId("rack-name"), "a swipe brings another piece forward").not.toHaveText(name); await page.waitForTimeout(1200);
    expect(await drawn(page), "a swipe wears nothing").toEqual(worn); expect(await changed(start, await person(page))).toBeLessThan(0.01);
    const ids = await pieces(page).evaluateAll((l) => l.map((e) => e.dataset.testid!.replace("rack-piece-", ""))), size = page.viewportSize()!;
    let last = start;
    for (const id of ids.slice(0, 2)) {
      await page.getByTestId(`rack-piece-${id}`).focus(); await page.waitForTimeout(900);
      const r = (await page.getByTestId(`rack-piece-${id}`).boundingBox())!; if (r.x + r.width / 2 < 0 || r.x + r.width / 2 > size.width) continue;
      await press(page, r.x + r.width / 2, r.y + r.height / 2); await expect(page.getByTestId("rack-take-off"), `${id} is worn`).toBeVisible(); const now = await person(page);
      expect((await parts(last, now)).upper, `${id} changes the mannequin`).toBeGreaterThan(0.03); last = now;
    }
    expect((await drawn(page)).length, "a shirt replaces a shirt").toBeLessThanOrEqual(worn.length + 1);
    await page.screenshot({ path: `${OUT}/${tag}-9-swapped.png` });
  });

  test("green-33: the jersey, then the charcoal denim under it", async ({ page }) => {
    await open(page); await page.goto("/wardrobe?save=green-33");
    await page.getByTestId("fit-save").click(); await expect(page.getByRole("dialog")).toHaveCount(0);
    if (await page.getByTestId("rack-uncover").count()) await page.getByTestId("rack-uncover").first().click();
    const start = await person(page, `${tag}-green-1`), hang = async (c: string) => { await category(page, c); const p = pieces(page).first(); await expect(p).toHaveCount(1); await page.waitForTimeout(2500); return (await p.getAttribute("data-testid"))!.replace("rack-piece-", ""); };
    await tapPiece(page, await hang("shirts")); await expect.poll(() => drawn(page)).toContain("football-jersey");
    const jersey = await person(page, `${tag}-green-2-jersey`); expect((await parts(start, jersey)).upper).toBeGreaterThan(0.08);
    await tapPiece(page, await hang("pants")); await expect.poll(() => drawn(page)).toContain("wide-denim");
    const denim = await person(page, `${tag}-green-3-denim`), d = await parts(jersey, denim);
    expect(await drawn(page)).toContain("football-jersey"); expect(d.lower, "charcoal instead of blue").toBeGreaterThan(0.05); expect(d.upper, "the jersey stays as it was").toBeLessThan(0.05);
  });
}
