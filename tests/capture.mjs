// The editor shell can appear before the same-origin page and its WASM Markdown.
// Re-check the active document and geometry on successive animation frames.
export async function waitForCapture(page, expectedPath = null, heading = null) {
  const result = await page.waitForFunction(async ({ expectedPath, heading }) => {
    // Playwright polls a synchronous predicate. The promise must resolve only
    // after a complete sample, including any retries needed after decode.
    const sample = async () => {
      const frame = document.querySelector(".cms-sheet__frame:not(.cms-sheet__frame--waiting)");
      const preview = frame?.contentDocument;
      if (frame && (!preview || preview.location.origin !== location.origin))
        throw Error("Expected a same-origin preview");
      if (expectedPath && preview?.location.pathname !== expectedPath) return false;
      if (document.querySelector(".cms-sheet__frame--waiting,.cms-sheet__pages--turning")) return false;
      if (preview && (!preview.querySelector(".zc-prose-md img") ||
          preview.querySelector(".zc-prose-md--pending,.zc-prose-md--error"))) return false;

      // A previous /pages response can stay perfectly still while the new
      // one is pending. Check the intended entry, including trailing spaces.
      const input = () => document.querySelector('[data-content-field-id="article-heading-field"] input');
      const cardTitle = () => preview?.querySelector(
        '.rounded-md:has(a[href="/journal/start-with-the-question"]) > h3',
      );
      const currentHeading = () => heading === null || (
        input()?.value === heading &&
        (!expectedPath || cardTitle()?.textContent === (heading || "〈Heading〉"))
      );
      if (!currentHeading()) return false;

      const docs = preview ? [document, preview] : [document];
      const images = docs.flatMap(doc => [...doc.images]);
      await Promise.all(docs.map(doc => doc.fonts.ready));
      await Promise.all(images.map(async img => {
        if (new URL(img.currentSrc || img.src).origin !== location.origin)
          throw Error("Expected a same-origin image");
        img.loading = "eager";
        await img.decode();
      }));

      let previous;
      for (let pass = 0; pass < 3; pass++) {
        await new Promise(requestAnimationFrame);
        if (!currentHeading() || document.querySelector(".cms-sheet__frame") !== frame ||
            frame?.contentDocument !== preview ||
            document.querySelector(".cms-sheet__frame--waiting,.cms-sheet__pages--turning")) return false;
        if (docs.some(doc => doc.fonts.status !== "loaded" || doc.getAnimations().some(a =>
          (a.pending || a.playState === "running") && Number.isFinite(a.effect?.getComputedTiming().endTime)
        ))) return false;
        const current = docs.flatMap(doc => [...doc.images]);
        if (current.length !== images.length || current.some((img, i) =>
          img !== images[i] || !img.complete || !img.naturalWidth || !img.naturalHeight)) return false;
        const bounds = JSON.stringify(docs.map(doc => [
          doc.documentElement.scrollHeight, doc.documentElement.scrollWidth,
          ...Array.from(doc.querySelectorAll("main,h1,h2,h3,iframe,img,input,button,dialog,[role=dialog],[role=textbox]"),
            el => el.getBoundingClientRect()),
        ]));
        if (previous && bounds !== previous) return false;
        previous = bounds;
      }
      return {
        colorScheme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
        theme: document.documentElement.dataset.theme,
        preview: preview?.location.pathname ?? null,
        ...(heading === null ? {} : {
          inputHeading: input().value,
          previewHeading: cardTitle()?.textContent ?? null,
        }),
        images: images.map(img => ({
          path: new URL(img.currentSrc).pathname,
          width: img.naturalWidth, height: img.naturalHeight,
          bounds: img.getBoundingClientRect().toJSON(),
        })),
      };
    };
    for (;;) {
      await new Promise(requestAnimationFrame);
      const ready = await sample();
      if (ready) return ready;
    }
  }, { expectedPath, heading }, { timeout: 30000, polling: "raf" });
  try {
    return await result.jsonValue();
  } finally {
    await result.dispose();
  }
}
