import { readFile, readdir } from "node:fs/promises";
import { expect, it } from "vitest";

it("preserves the package-owned image seed and references it from the Studio project", async () => {
  const images = new URL("../images-src/", import.meta.url);
  const files = ["studio-workbench.webp", "studio-wall.webp", "studio-review.webp", "journal-question.webp", "journal-map.webp"];
  const manifest = JSON.parse(await readFile(new URL("manifest.json", images), "utf8")) as { file: string }[];
  expect(manifest.map(({ file }) => file)).toEqual(files);
  expect((await readdir(images)).sort()).toEqual([...files, "manifest.json"].sort());
  const catalog = JSON.parse(await readFile(new URL("../cms/assets/catalog.json", import.meta.url), "utf8")) as { records: { document: { fileName: string; id: string } }[] };
  expect(catalog.records.map(({ document }) => document.fileName)).toEqual(files);
  const project = await readFile(new URL("../site-project.json", import.meta.url), "utf8");
  // studio-review.webp is seeded but not yet referenced; it is reserved for the services lead image (out of scope, see #695).
  const referenced = catalog.records.filter(({ document }) => document.fileName !== "studio-review.webp");
  for (const { document } of referenced) expect(project).toContain(`/uploaded-assets/asset-${document.id}`);
});

it("binds every seed version to both input copies and keeps the unused image private", async () => {
  const { createHash } = await import("node:crypto");
  type Version = { fileName: string; checksum: string; url: string; byteLength: number };
  const manifest = JSON.parse(await readFile(new URL("../seed-manifest.json", import.meta.url), "utf8")) as {
    versions: Version[];
    pins: Version[];
  };
  expect(manifest.versions).toHaveLength(5);
  for (const image of manifest.versions) {
    const source = await readFile(new URL("../images-src/" + image.fileName, import.meta.url));
    const hash = createHash("sha256").update(source).digest("hex");
    expect(hash).toBe(image.checksum);
    expect(source.byteLength).toBe(image.byteLength);
    expect(image.url).toBe("/uploaded-assets/sha256-" + hash + ".webp");
    const version = await readFile(new URL("../cms/assets/versions/sha256-" + hash + ".webp", import.meta.url));
    expect(version.equals(source)).toBe(true);
  }
  expect(manifest.pins.map(pin => pin.fileName).sort()).toEqual([
    "journal-map.webp", "journal-question.webp", "studio-wall.webp", "studio-workbench.webp",
  ]);
});
