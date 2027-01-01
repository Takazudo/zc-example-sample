import { waitForCapture } from "./capture.mjs";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { runtime, origin, visitor, email, temp } from "./runtime.mjs";

import seed from "../seed-manifest.json" with { type: "json" };

const reference = process.env.SAMPLE_REFERENCE_DIST || "dist-site";
const baseline = "https://static.example.test";
const articles = ["review-in-small-loops", "map-the-moving-parts", "start-with-the-question"].map(slug => "/journal/" + slug);
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
async function exercise(colorScheme, app, original) {
  const output = "test-results/browser" + (colorScheme === "dark" ? "/dark" : "");
  await mkdir(output, { recursive: true });
  const reports = [];
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
    [767, 900],
    [768, 900],
  ]) {
    if (original && [767, 768].includes(width)) continue;
    const locale = width === 390 ? "ja" : "en";
    const context = await browser.newContext({
      viewport: { width, height },
      locale,
      colorScheme,
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log("browser", e.message.slice(0, 140));
    });
    await context.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const path = url.pathname + url.search;
      if (url.origin === baseline) {
        const file = /^\/(?:assets|uploaded-assets)\//.test(url.pathname)
          ? url.pathname
          : "/index.html";
        return route.fulfill({ path: reference + file });
      }
      if (![origin, visitor].includes(url.origin)) return route.abort();
      const headers = await req.allHeaders();
      delete headers["content-length"];
      delete headers.host;
      delete headers["accept-encoding"];
      const result = await (url.origin === origin ? app.browserAdmin : app.read)(
        path,
        {
          method: req.method(),
          headers,
          body: req.postDataBuffer() ?? undefined,
        },
      );
      const out = Object.fromEntries(result.headers);
      delete out["content-length"];
      delete out["content-encoding"];
      if (result.status >= 400)
        console.log("HTTP", result.status, url.pathname);
      return route.fulfill({
        status: result.status,
        headers: out,
        body: Buffer.from(await result.arrayBuffer()),
      });
    });
    for (const path of original ? [] : seed.paths) {
      const pair = [], captures = [];
      for (const host of [baseline, visitor]) {
        await page.goto(host + path);
        await page.locator("h1").first().waitFor({ timeout: 8000 });
        if (path !== "/journal") {
          await page.locator(".zc-prose-md > :is(p,h2)").first().waitFor({ timeout: 8000 });
          assert.equal(await page.locator(".zc-prose-md--pending,.zc-prose-md--error").count(), 0);
          assert.equal(await page.locator(".zc-prose-md img").count(), path === "/services" ? 0 : 1);
        }
        if (path === "/" || path === "/journal")
          assert.deepEqual(await page.locator('a[href^="/journal/"]').evaluateAll(els => els.map(el => el.getAttribute("href"))), articles);
        if (host === visitor) {
          const url = seed.site + path;
          assert.equal(await page.locator('link[rel=canonical]').getAttribute("href"), url);
          assert.equal(await page.locator('meta[property="og:url"]').getAttribute("content"), url);
          const og = await page.locator('meta[property="og:image"]').getAttribute("content");
          assert.ok(seed.pins.some(p => seed.site + p.url === og), og);
        }
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(
            [...document.images].map((img) => {
              img.loading = "eager";
              return img.decode();
            }),
          );
        });
        const measured = await page.evaluate(() => {
          const css = getComputedStyle(document.documentElement);
          const metrics = [
            ...document.querySelectorAll(
              "h1,h2,h3,p,img,a,button,.grid,.zc-prose-md,.rounded-md",
            ),
          ]
            .filter((e) => e.getBoundingClientRect().width > 0)
            .map((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              const s = getComputedStyle(el);
              return [
                el.tagName,
                el.textContent, el.getAttribute("href"), el.getAttribute("src"), el.getAttribute("alt"),
                x,
                y,
                width,
                height,
                s.fontFamily,
                s.fontSize,
                s.lineHeight,
                s.color,
                s.padding,
                s.margin, s.gap, s.backgroundColor, s.fontWeight, s.gridTemplateColumns,
              ];
            });
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            tokens: ["--color-bg", "--text-title", "--text-heading", "--spacing-hsp-md"].map(t => css.getPropertyValue(t)),
            metrics,
          };
        });
        pair.push(measured);
        captures.push(await page.screenshot({
          path:
            output +
            "/" +
            width +
            "-" +
            (host === visitor ? "visitor" : "original") +
            "-" +
            (path.slice(1).replaceAll("/", "_") || "home") +
            ".png",
          fullPage: true,
        }));
      }
      const match = JSON.stringify(pair[0]) === JSON.stringify(pair[1]) && captures[0].equals(captures[1]);
      reports.push({ revision, reference, colorScheme, width, height, locale, path, match, pair });
      console.log(
        width,
        path,
        match,
        pair[0].metrics.length,
        pair[1].metrics.length,
      );
      await writeFile(
        output + "/metrics.json",
        JSON.stringify(reports, null, 2),
      );
    }
    if (!original) {
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("href")), "#main-content");
      await page.keyboard.press("Enter");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "main-content");
    }
    if ([767, 768].includes(width)) {
      assert.deepEqual(errors, []);
      await context.close();
      continue;
    }
    if (width === 390 && colorScheme === "light") {
      await page.goto(origin + "/signin");
      await page.locator("input[name=email]").fill(email);
      await page.locator('form[action="/signin/code"] button').first().click();
      await page.waitForURL(/sent=1/);
      await page.locator("input[name=code]").fill(app.messages.at(-1).code);
      await page.locator('form[action="/signin/verify"] button').click();
      await page.waitForURL(/\/team/);
      await context
        .storageState({ path: undefined })
        .then((state) => (globalThis.session = state.cookies));
    } else await context.addCookies(globalThis.session);
    for (const path of [
      "/team",
      "/content",
      "/assets",
      "/composer",
      "/projects/zc-example-sample/members",
    ]) {
      await page.goto(origin + path);
      if (["/content", "/assets", "/composer"].includes(path)) {
        await page
          .locator(".cms-opening")
          .waitFor({ state: "hidden", timeout: 30000 });
        await page
          .locator("main h1")
          .filter({ visible: true })
          .filter({ hasNotText: "Opening the project" })
          .first()
          .waitFor({ timeout: 30000 });
        await page
          .getByText(
            path === "/content"
              ? (locale === "ja" ? "コンテンツの種類" : "Content types")
              : path === "/assets"
                ? "All assets"
                : "Page composition",
            { exact: true },
          )
          .first()
          .waitFor({ state: "attached", timeout: 30000 });
      }
      if (path === "/assets") {
        for (const version of seed.versions) {
          const tile = page.locator(".cms-asset-tile").and(page.getByTitle(version.fileName, { exact: true }));
          await tile.locator("img").evaluate(async img => {
            img.loading = "eager";
            await img.decode();
          });
          assert.equal(await tile.locator("img").getAttribute("src"), version.url);
        }
      }
      const homePreview = width === 1440 && ["/content", "/composer"].includes(path);
      const capture = await waitForCapture(page, homePreview ? "/" : null);
      if (["/content", "/assets", "/composer"].includes(path)) assert.equal(capture.theme, colorScheme);
      const measurements = await page.evaluate(() => ({
        language: navigator.language,
        overflow: document.documentElement.scrollWidth - innerWidth,
        items: [...document.querySelectorAll("h1,h2,button,a,input,img")]
          .filter(el => el.getBoundingClientRect().width)
          .map(el => {
            const s = getComputedStyle(el);
            return {
              tag: el.tagName,
              label: el.getAttribute("title") || el.textContent.slice(0, 80),
              bounds: el.getBoundingClientRect().toJSON(),
              font: s.font, lineHeight: s.lineHeight, padding: s.padding,
              margin: s.margin, color: s.color, outline: s.outline,
            };
          }),
      }));
      assert.equal(measurements.overflow, 0);
      const name = output + "/" + width + (original ? "-original-admin-" : "-admin-") +
        path.slice(1).replaceAll("/", "_");
      await writeFile(name + ".json",
        JSON.stringify({revision, path, width, height, locale, colorScheme, capture, ...measurements}, null, 2));
      console.log(width, path, measurements.items.length, "controls and images");
      await page.screenshot({ path: name + ".png" });
      await page.keyboard.press("Tab");
      assert.ok(
        await page.evaluate(() => document.activeElement !== document.body),
      );
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  if (!original) assert.equal(reports.length, 28);
  assert.ok(reports.every((r) => r.match && r.pair[1].overflow === 0));
}
async function run(editor) {
  const app = await runtime(await temp(), true, editor);
  try {
    await app.setup();
    for (const theme of ["light", "dark"]) await exercise(theme, app, Boolean(editor));
  } finally {
    await app.close();
  }
}
try {
  await run();
  if (process.env.SAMPLE_REFERENCE_EDITOR) await run(process.env.SAMPLE_REFERENCE_EDITOR);
} finally {
  await browser.close();
}
