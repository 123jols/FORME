// node scripts/heavy.mjs gpu -- node tests/backend/browser/guest.mjs
// A guest makes things, creates an account, and finds them on another device. A second account sees none of it.
import sharp from "sharp";
import { check, enter, go, open, person, shot, synced, walk } from "./kit.mjs";

const coat = () => sharp({ create: { width: 400, height: 500, channels: 3, background: "#7a1f2b" } }).jpeg().toBuffer();
await walk(async () => {
  const ana = person("ana"), ben = person("ben"), name = "Wool coat";
  const a = await open();
  await go(a, "/discover");
  await shot(a, "discover-guest-1440", true);
  await a.locator("main ul button").first().click();
  await a.getByRole("button", { name: "Save", exact: true }).click();
  await shot(a, "look-sheet-1440");
  await go(a, "/closet");
  await a.getByTestId("closet-add").click();
  await a.getByTestId("closet-file").setInputFiles({ name: "coat.jpg", mimeType: "image/jpeg", buffer: await coat() });
  await a.getByAltText("Your photo").waitFor();
  await a.getByLabel("Name", { exact: true }).fill(name);
  await a.getByTestId("closet-save").click();
  await a.getByText(name).first().waitFor();
  await go(a, "/profile");
  await shot(a, "sign-in-1440");
  await enter(a, ana, "up");
  await synced(a);
  await shot(a, "profile-1440", true);

  const phone = await open("390x844");
  await go(phone, "/profile");
  await shot(phone, "sign-in-390");
  await enter(phone, ana, "in");
  await synced(phone);
  await shot(phone, "profile-390", true);
  await go(phone, "/closet");
  const item = phone.locator('[data-testid^="closet-item-"]').filter({ hasText: name });
  check("the coat is on the phone", await item.waitFor().then(() => true, () => false));
  await phone.waitForTimeout(1500);
  check("with its photo", (await item.locator("img").first().evaluate((i) => i.naturalWidth).catch(() => 0)) > 100);
  await go(phone, "/lookbook");
  await shot(phone, "lookbook-after-sync-390");

  // Another person signs in where work of a guest is waiting.
  const b = await open();
  await enter(b, ben, "up");
  await synced(b);
  await go(b, "/closet");
  check("another account does not see the coat", (await b.getByText(name).count()) === 0);
  const g = await open("390x844");
  await go(g, "/discover");
  await g.locator("main ul button").first().click();
  await g.getByRole("button", { name: "Save", exact: true }).click();
  await enter(g, ben, "in");
  await g.getByText("There is work in this browser").waitFor();
  await shot(g, "guest-question-390");
  await g.getByRole("button", { name: "Add them to my account" }).click();
  await synced(g);
  await g.getByRole("button", { name: "Sign out" }).click();
  await g.getByLabel("Email").waitFor();
  await enter(g, ana, "in");
  await g.getByText("This browser holds another account's data").waitFor();
  await shot(g, "other-account-390");
  await g.getByRole("button", { name: "Use only what is in the account" }).click();
  await g.getByRole("button", { name: "Yes, replace it" }).click();
  await synced(g);
  await go(g, "/closet");
  check("after switching accounts the browser shows the other closet", await g.getByText(name).first().waitFor().then(() => true, () => false));
});
