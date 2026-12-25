// node scripts/heavy.mjs gpu -- node tests/backend/browser/social.mjs
// Post, review, like, comment, follow, poll, report, block, private link and moderation, between three people.
import { check, enter, go, grant, open, person, shot, stamp, synced, walk } from "./kit.mjs";

const seen = (l) => l.first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function publish(page, name) {
  await go(page, "/profile");
  await button(page, "Edit profile").click();
  await page.getByLabel("Name people see").fill(name);
  await page.getByLabel("Handle").fill(`${name.toLowerCase()}_${stamp}`);
  await page.getByLabel("Public, so I can share looks").check();
  await button(page, "Save profile").click();
  await page.getByText("Waiting for a moderator").waitFor();
}
await walk(async () => {
  const ana = person("ana"), ben = person("ben"), mod = person("mod"), title = `Night train ${stamp}`;
  const a = await open(), b = await open("390x844"), m = await open();
  grant(mod.email);
  await enter(m, mod, "up");
  await go(m, "/moderation");
  check("the moderator's desk opens", await seen(m.getByRole("heading", { name: "Reports" })));

  await enter(a, ana, "up");
  await publish(a, "Ana");
  await go(a, "/discover");
  for (const i of [0, 1]) { await a.locator("main ul button").nth(i).click(); await button(a, "Save").click(); await button(a, "Close").click(); }
  await go(a, "/lookbook");
  const share = async (i) => { await a.getByRole("button", { name: /^More for/ }).nth(i).click(); await button(a, "Share").click(); };
  await share(0);
  await button(a, "Make the link").click();
  const link = await a.getByLabel("Link", { exact: true }).inputValue();
  await shot(a, "private-link-1440");
  await button(a, "Post").click();
  await a.getByLabel("Title").fill(title);
  await a.getByLabel("Text").fill("Everything loose, shoes kept quiet.");
  await shot(a, "post-form-1440");
  await button(a, "Post it").click();
  await a.getByText("Sent. It appears").waitFor();
  await share(0);
  await button(a, "Poll").click();
  await a.getByLabel("Question").fill(`Which one ${stamp}`);
  await a.getByRole("group", { name: /Against/ }).getByRole("checkbox").first().check();
  await button(a, "Start the poll").click();
  await a.getByText("Sent. It appears").waitFor();

  await enter(b, ben, "up");
  await go(b, "/discover");
  check("a post is not public before review", !(await b.getByText(title).count()));
  await go(b, new URL(link).pathname);
  check("a private link opens for someone else", await seen(button(b, "Try it on")));
  await shot(b, "shared-390");
  await go(b, "/moderation");
  check("others are turned away from moderation", await seen(b.getByText("This page is for moderators.")));

  await go(m, "/moderation");
  await m.getByText(title).waitFor();
  await shot(m, "moderation-1440", true);
  const approve = async (text) => { const row = m.locator("li").filter({ hasText: text }); await row.getByRole("button", { name: "Approve" }).click(); await row.waitFor({ state: "detached" }); };
  await approve(title); await approve(`Which one ${stamp}`); await approve(`ana_${stamp}`);

  await go(b, "/discover");
  await b.getByRole("button", { name: new RegExp(title) }).scrollIntoViewIfNeeded();
  await shot(b, "discover-people-390");
  await b.getByRole("button", { name: new RegExp(title) }).click();
  await button(b, "Like the post").click();
  check("one like is counted", await seen(b.getByText("1 person likes this")));
  await button(b, "Report").click();
  await shot(b, "report-390");
  await button(b, "Spam").click(); await button(b, "Send report").click();
  await b.getByText("A moderator will look at it").waitFor();
  await b.getByLabel("Add a comment").fill("Where is the coat from?");
  await button(b, "Send").click();
  await b.getByText("Others see it once").waitFor();
  await shot(b, "post-390", true);
  await button(b, "Close").click();
  await b.getByRole("button", { name: new RegExp(`Which one ${stamp}`) }).click();
  await b.getByRole("dialog").locator("button[aria-pressed]").first().click();
  check("votes show after voting", await seen(b.getByText("1 of 1")));
  await shot(b, "poll-390");
  await go(b, `/u/ana_${stamp}`);
  await button(b, "Follow").click();
  check("one follower is counted", await seen(b.getByText("1 follower")));
  await shot(b, "person-390");
  await button(b, "Block").click(); await button(b, "Block Ana").click();
  await b.getByText("Blocked. You no longer").waitFor();
  await go(b, "/discover");
  await b.waitForTimeout(1500);
  check("a blocked person's posts are gone", !(await b.getByText(title).count()));

  await go(m, "/moderation");
  check("the report arrived", await seen(m.getByText("A post was reported: spam")));
  await m.locator("li").filter({ hasText: title }).getByRole("button", { name: "Dismiss the report" }).first().click();
  await go(a, "/profile");
  await synced(a);
  await a.getByText("Your post is public now").first().waitFor();
  await shot(a, "profile-public-1440", true);
  await go(a, "/settings");
  await a.getByText("Private links").waitFor();
  await shot(a, "settings-1440", true);
  await button(a, "Stop sharing").click();
  await a.getByText("No link is open.").waitFor();
  await go(b, new URL(link).pathname);
  check("a withdrawn link is closed", await seen(b.getByText("This link has expired or was withdrawn.")));
  await go(b, "/settings");
  await shot(b, "settings-390", true);
  await button(b, "Delete my account").click();
  await b.getByLabel("Password").fill(ben.password);
  await button(b, "Delete it").click();
  check("the account can be deleted", await seen(b.getByText("Your account is deleted")));
});
