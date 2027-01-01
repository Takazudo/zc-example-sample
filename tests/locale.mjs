import { expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { waitForCapture } from "./capture.mjs";

export const messages = {
  ja: {
    open: "ナビゲーションを開く", collapse: "サイドバーを閉じる", close: "閉じる",
    saved: "下書き保存済み", confirm: "公開", published: "CMS に公開しました",
    compare: /^第[0-9]+版と比較$/, restore: /^第[0-9]+版を復元$/,
    conflict: "同じ項目が別の場所でも変更されました",
    mine: "自分の入力内容", theirs: "別の場所で保存された内容", keep: "編集を続ける",
    opening: "プロジェクトを開いています…", failed: "エディターを開けませんでした", retry: "再試行",
    controls: { save: "下書きを保存", history: "履歴", drafts: "下書き", publish: "公開…" },
  },
  en: {
    open: "Open navigation", collapse: "Collapse sidebar", close: "Close",
    saved: "Draft saved", confirm: "Publish", published: "Published to the CMS",
    compare: /^Compare version [0-9]+$/, restore: /^Restore version [0-9]+$/,
    conflict: "Changed in two places",
    mine: "Your text", theirs: "Saved elsewhere", keep: "Keep editing",
    opening: "Opening the project…", failed: "The editor could not be opened", retry: "Try again",
    controls: { save: "Save draft", history: "History", drafts: "Drafts", publish: "Publish…" },
  },
};

// In Japanese, both the draft list and the save action start with 下書き.
export const draftList = (page, labels) => page.getByRole("button", {
  name: new RegExp("^" + labels.controls.drafts + "(?: [0-9]+)?$"),
});

// Exercise the installed editor on its own route, with no team-console fallback.
// One controlled chunk failure makes opening, failure and retry observable.
export async function inspectLocale(page, url, lang, revision) {
  const width = page.viewportSize().width;
  const output = "test-results/editor/locale";
  await mkdir(output, { recursive: true });
  const base = output + "/" + width + "-" + lang;
  const expected = messages[lang];
  const { opening, failed, retry: retryLabel, controls } = expected;
  const report = {
    revision, width, lang, expected: { opening, failed, retry: retryLabel, controls }, states: [],
  };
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
    await page.getByRole("button", { name: expected.open, exact: true }).click();
  const drafts = draftList(page, expected);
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
  expect(report.controls).toEqual(expected.controls);
  await page.context().close();
}
