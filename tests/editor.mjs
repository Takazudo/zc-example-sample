import { draftList, inspectLocale, messages } from "./locale.mjs";
import { waitForCapture } from "./capture.mjs";
import { execFileSync } from "node:child_process";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { runtime, origin, temp, login } from "./runtime.mjs";

const revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const directory = theme => "test-results/editor" + (theme === "dark" ? "/dark" : "");

const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const detail =
  "/content?provider=content-filesystem&model=journal-articles&entry=article-first-question";
const headings = {
  "empty-title": "",
  "long-title": "A long title for the next article ".repeat(10),
  saved: "A local draft for review",
};
const title = (page) =>
  page.getByRole("textbox", { name: "Heading", exact: true });
const save = (page, labels) =>
  page.getByRole("button", { name: labels.controls.save, exact: true });
async function saveDraft(page, heading, labels) {
  await title(page).fill(heading);
  await expect(save(page, labels)).toBeEnabled();
  await waitForCapture(page, page.viewportSize().width === 1440 ? "/" : null, heading);
  await save(page, labels).click();
  await expect(page.locator(".cms-save-hint")).toHaveText(labels.saved, { timeout: 30000 });
  await expect(save(page, labels)).toBeDisabled();
  await page.locator(".cms-toast").waitFor({ state: "hidden" });
}
const open = async (page, path) => {
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
};
const record = async (page, state, reference, output) => {
  const width = page.viewportSize().width;
  const about = state === "preview" || (width === 1440 && state === "preview-field");
  const editor = !["permission-denied", "error"].includes(state);
  const expected = about ? "/about" : width === 1440 && editor ? "/" : null;
  // Form validation, Markdown controls and the save toast change the layout
  // independently of the document preview.
  if (["empty-title", "new"].includes(state))
    await page.getByRole("textbox", { name: "Body", exact: true }).waitFor();
  if (state === "empty-title")
    await page.getByText(/^Moves from .* to .*Heading/).waitFor();
  if (state === "long-title")
    await page.getByText(/^Moves from .* to A long title for the next article/).waitFor();
  if (state === "history")
    await page.locator(".cms-toast").waitFor({ state: "hidden" });
  const heading = headings[state] ?? null;
  const ready = await waitForCapture(page, expected, heading);
  if (heading !== null) {
    expect(ready.inputHeading).toBe(heading);
    if (expected) expect(ready.previewHeading).toBe(heading || "〈Heading〉");
  }
  if (editor) expect(ready.theme).toBe(ready.colorScheme);
  const name = width + (reference ? "-original-" : "-") + state;
  await page.screenshot({ path: output + "/" + name + ".png" });
  const measured = await page.evaluate(() => ({
    locale: navigator.language,
    path: location.pathname + location.search,
    viewport: [innerWidth, innerHeight],
    overflow: document.documentElement.scrollWidth - innerWidth,
    controls: [
      ...document.querySelectorAll("h1,h2,input,button,[role=dialog],textarea,[role=textbox]"),
    ]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const {
          fontSize,
          fontFamily,
          lineHeight,
          padding,
          margin,
          outline,
          color,
        } = getComputedStyle(el);
        return {
          tag: el.tagName,
          focused: document.activeElement === el,
          x,
          y,
          width,
          height,
          fontSize,
          fontFamily,
          lineHeight,
          padding,
          margin,
          outline,
          color,
        };
      }),
  }));
  await writeFile(
    output + "/" + name + ".json",
    JSON.stringify({revision, state, capture: ready, ...measured}, null, 2),
  );
  expect(measured.overflow).toBe(0);
  console.log(
    name,
    await page.evaluate(() => ({
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      focus: document.activeElement.tagName,
    })),
  );
};
async function exercise(width, colorScheme, reference, extraLocale) {
  const language = extraLocale ?? (width === 390 ? "ja" : "en");
  const labels = messages[language];
  const output = directory(colorScheme) + (extraLocale ? "/locale/" + language : "");
  const capture = (page, state) => record(page, state, reference, output);
  await mkdir(output, { recursive: true });
  const app = await runtime(await temp(), true, reference);
  let page;
  try {
    await app.setup();
    const cookie = await login(app);
    const make = async (cookie, locale = language) => {
      const ctx = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 900 },
        locale,
        colorScheme,
      });
      await ctx.addCookies([
        {
          name: cookie.split("=")[0],
          value: cookie.slice(cookie.indexOf("=") + 1),
          url: origin,
          httpOnly: true,
          secure: true,
        },
      ]);
      const p = await ctx.newPage();
      p.setDefaultTimeout(35000);
      await ctx.route("**/*", async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = await req.allHeaders();
        delete headers.host;
        delete headers["content-length"];
        delete headers["accept-encoding"];
        const res = await app.browserAdmin(url.pathname + url.search, {
          method: req.method(),
          headers,
          body: req.postDataBuffer() ?? undefined,
        });
        const out = Object.fromEntries(res.headers);
        delete out["content-length"];
        delete out["content-encoding"];
        return route.fulfill({
          status: res.status,
          headers: out,
          body: Buffer.from(await res.arrayBuffer()),
        });
      });
      return p;
    };
    if (!reference && !extraLocale && colorScheme === "light") {
      for (const lang of ["ja", "en"])
        await inspectLocale(await make(cookie, lang), origin + detail, lang, revision);
    }
    page = await make(cookie);
    await open(page, "/sitemapper?provider=sitemap-filesystem&sitemap=sample-studio-sitemap&page=about-node");
    if (width === 390) await page.getByRole("button", { name: "Open preview" }).click();
    const frame = page.frameLocator(".cms-sheet__frame:not(.cms-sheet__frame--waiting)");
    const paragraph = frame.getByText(/^Each of us leads one part of a project/);
    await paragraph.waitFor();
    await capture(page, "preview");
    if (!reference && !extraLocale && process.env.SAMPLE_REFERENCE_EDITOR) {
      const load = name => readFile(output + "/" + width + "-" + name);
      const original = JSON.parse(await load("original-preview.json"));
      const actual = JSON.parse(await load("preview.json"));
      expect(actual.controls).toEqual(original.controls);
      expect((await load("original-preview.png")).equals(await load("preview.png"))).toBe(true);
    }
    await paragraph.click();
    await expect(page.getByRole("textbox", { name: "Body", exact: true })).toBeFocused({ timeout: 10000 });
    await capture(page, "preview-field");
    await open(page, detail);
    await title(page).waitFor();
    await title(page).fill(headings["empty-title"]);
    await capture(page, "empty-title");
    await title(page).fill(headings["long-title"]);
    await capture(page, "long-title");
    if (!reference && !extraLocale && process.env.SAMPLE_REFERENCE_EDITOR && width === 1440) {
      const pair = await Promise.all(["original-long-title", "long-title"].map(state =>
        readFile(output + "/" + width + "-" + state + ".png")));
      expect(pair[0].equals(pair[1])).toBe(true);
    }
    await saveDraft(page, headings.saved, labels);
    await capture(page, "saved");
    await page.getByRole("button", { name: labels.controls.history, exact: true }).click();
    const history = page.getByRole("dialog", { name: labels.controls.history });
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history.getByRole("button", { name: labels.compare })).toBeVisible();
    await expect(history.getByRole("button", { name: labels.restore })).toBeEnabled();
    await capture(page, "history");
    await history.getByRole("button", { name: labels.close, exact: true }).click();
    if (width === 390)
      await page.getByRole("button", { name: labels.open, exact: true }).click();
    await draftList(page, labels).click();
    const publish = page.getByRole("button", { name: labels.controls.publish, exact: true });
    if (width === 390) {
      // The native modal is above the narrow drawer's inert main region.
      await expect(publish).toBeVisible();
      await capture(page, "drafts");
      for (let step = 0; step < 15; step++) {
        if (await publish.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press("Tab");
      }
      await expect(publish).toBeFocused();
      await page.keyboard.press("Enter");
    } else {
      await capture(page, "drafts");
      await publish.click();
    }
    const review = page.getByRole("dialog", { name: labels.confirm, exact: true });
    const confirm = review.getByRole("button", { name: labels.confirm, exact: true });
    await expect(confirm).toBeEnabled({ timeout: 15000 });
    await capture(page, "review");
    // Keep the original paired cancellation path. The other language uses
    // its own isolated workerd stores to apply the reviewed draft via the UI.
    if (extraLocale) {
      const visitor = async () => {
        const res = await app.read("/journal/start-with-the-question");
        expect(res.status).toBe(200);
        return res.text();
      };
      expect(await visitor()).not.toContain(headings.saved);
      if (width === 390) {
        // A native showModal() escapes the drawer's inert ancestor. Check real
        // pointer hit testing on the top layer before clicking the button.
        const point = await confirm.evaluate(button => {
          const rect = button.getBoundingClientRect();
          const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
          if (!button.closest("dialog:modal") || !button.contains(document.elementFromPoint(x, y)))
            throw Error("Publication button is not the topmost pointer target");
          return { x, y };
        });
        await page.mouse.click(point.x, point.y);
      } else {
        await confirm.click();
      }
      await expect(page.getByText(labels.published, { exact: true })).toBeVisible({ timeout: 15000 });
      expect(await visitor()).toContain(headings.saved);
    } else {
      await page.keyboard.press("Escape");
    }
    const collapse = page.getByRole("button", { name: labels.collapse, exact: true });
    if (width === 390 && (await collapse.isVisible())) await collapse.click();
    await title(page).fill("Unsaved in the first browser");
    const other = await make(cookie);
    await open(other, detail);
    await saveDraft(other, "Saved in the second browser", labels);
    await save(page, labels).click();
    const conflict = page.getByRole("dialog", { name: labels.conflict, exact: true });
    await expect(conflict).toBeVisible({ timeout: 15000 });
    await expect(conflict.getByText(labels.mine, { exact: true })).toBeVisible();
    await expect(conflict.getByText(labels.theirs, { exact: true })).toBeVisible();
    await expect(conflict.getByRole("button", { name: labels.keep, exact: true })).toBeVisible();
    await expect(save(conflict, labels)).toBeEnabled();
    await capture(page, "conflict");
    console.log("Editor actions", width, colorScheme, language, labels.saved,
      labels.controls.history, extraLocale ? labels.published : labels.confirm, labels.conflict);
    if (extraLocale) return;
    await open(other, "/content?provider=content-filesystem&model=journal-articles");
    await other.getByRole("button", { name: /^Add entry/ }).click();
    await title(other).waitFor();
    await capture(other, "new");
    const invite = await app.admin("/projects/zc-example-sample/invite", {
      method: "POST",
      headers: {
        origin,
        cookie,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "email=writer%40example.test",
    });
    expect(invite.status).toBe(303);
    const verified = await app.admin("/signin/verify", {
      method: "POST",
      headers: { origin, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: app.messages.at(-1).code }).toString(),
    });
    const member = await make(
      verified.headers.get("set-cookie").split(";")[0],
    );
    const denial = await member.goto(
      origin + "/projects/zc-example-sample/members",
    );
    expect(denial.status()).toBe(403);
    await capture(member, "permission-denied");
    const guest = await make("invalid=invalid");
    await open(guest, "/signin?sent=1");
    await guest.locator("input[name=code]").fill("invalid");
    await guest.locator('form[action="/signin/verify"] button').click();
    await guest.locator("[autofocus]").waitFor();
    await capture(guest, "error");
  } catch (error) {
    if (page) console.log((await page.locator("body").innerText()).slice(0, 500));
    throw error;
  } finally {
    for (const context of browser.contexts()) await context.close();
    await app.close();
  }
}
try {
  for (const width of [390, 1440]) {
    for (const theme of ["light", "dark"]) {
      if (process.env.SAMPLE_REFERENCE_EDITOR) await exercise(width, theme, process.env.SAMPLE_REFERENCE_EDITOR);
      await exercise(width, theme);
      await exercise(width, theme, undefined, width === 390 ? "en" : "ja");
    }
  }
} finally {
  await browser.close();
}
