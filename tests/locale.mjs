import { expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { waitForCapture } from "./capture.mjs";

const messages = {
  ja: {
    opening: "プロジェクトを開いています…", failed: "エディターを開けませんでした", retry: "再試行",
    controls: { save: "下書きを保存", history: "履歴", drafts: "下書き", publish: "公開…" },
  },
  en: {
    opening: "Opening the project…", failed: "The editor could not be opened", retry: "Try again",
    controls: { save: "Save draft", history: "History", drafts: "Drafts", publish: "Publish…" },
  },
};

// Exercise the installed editor on its own route, with no team-console fallback.
// One controlled chunk failure makes opening, failure and retry observable.
export async function inspectLocale(page, url, lang, revision) {
  const width = page.viewportSize().width;
  const output = "test-results/editor/locale";
  await mkdir(output, { recursive: true });
  const base = output + "/" + width + "-" + lang;
  const expected = messages[lang];
  const report = { revision, width, lang, expected, states: [] };
  const capture = async state => {
    const measured = await page.evaluate(() => ({
      locale: navigator.language,
      lang: document.documentElement.lang,
      path: location.pathname,
      overflow: document.documentElement.scrollWidth - innerWidth,
      heading: document.querySelector("main h1")?.textContent,
    }));
    expect(measured.lang).toBe(lang);
    expect(measured.path).toBe("/content");
    expect(measured.overflow).toBe(0);
    report.states.push({ state, ...measured });
    await page.screenshot({ path: base + "-" + state + ".png" });
  };
  const gate = Promise.withResolvers();
  await page.route(/\/assets\/App-[\w-]+\.js$/, async route => {
    await gate.promise;
    await route.abort("failed");
  }, { times: 1 });
  try {
    await page.goto(url, { waitUntil: "commit" });
    await expect(page.locator(".cms-opening h1")).toHaveText(expected.opening, { timeout: 30000 });
    await capture("opening");
  } finally {
    gate.resolve();
  }
  await expect(page.locator(".cms-opening h1")).toHaveText(expected.failed, { timeout: 30000 });
  const retry = page.getByRole("button", { name: expected.retry, exact: true });
  await expect(retry).toBeVisible();
  await capture("failure");
  await retry.click();
  await expect(page.getByRole("textbox", { name: "Heading", exact: true }))
    .toHaveValue("Start with the question", { timeout: 30000 });
  await page.getByRole("textbox", { name: "Body", exact: true }).waitFor();
  await waitForCapture(page, width === 1440 ? "/" : null);
  await capture("article");
  const save = await page.locator(".cms-save-bar button[type=submit]").innerText();
  const history = await page.locator(".cms-editor-options button").filter({ hasText: /^(History|履歴)$/ }).innerText();
  if (width === 390)
    await page.getByRole("button", { name: /^(Open navigation|ナビゲーションを開く)$/ }).click();
  const drafts = page.getByRole("button", { name: /^(Drafts|下書き)/ });
  const label = await drafts.locator("span").first().innerText();
  await drafts.click();
  const review = page.getByRole("button", { name: /^(Publish…|公開…)$/ });
  await review.waitFor();
  await waitForCapture(page, width === 1440 ? "/" : null);
  await capture("drafts");
  report.controls = { save, history, drafts: label, publish: await review.innerText() };
  report.missing = Object.keys(expected.controls).filter(k => report.controls[k] !== expected.controls[k]);
  await writeFile(base + ".json", JSON.stringify(report, null, 2));
  console.log("Editor locale", width, lang, report.controls);
  for (const [key, label] of Object.entries(report.controls))
    expect([messages.en.controls[key], expected.controls[key]]).toContain(label);
  if (lang === "en") expect(report.missing).toEqual([]);
  if (report.missing.length)
    console.warn("Japanese control coverage incomplete (Composer #1342)", width, report.missing);
  await page.context().close();
}
