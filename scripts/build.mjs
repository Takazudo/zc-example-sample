import assert from "node:assert/strict";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile, cp, copyFile, readdir, readFile, rm } from "node:fs/promises";

const sha = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
// ProseMd uses Vite ?url imports on browser activation. Reuse the hashed
// resources emitted by the installed tool. Neither Worker compiles WASM.
const resources = new Map();
await rm("dist/public", { recursive: true, force: true });
await mkdir("dist/public/runtime", { recursive: true });
for (const name of await readdir("dist-site/assets")) {
  const match = /^(zfb_md_wasm_render_(?:bg|glue\.zfb-resource))-[\w-]+(\.wasm|\.mjs)$/.exec(name);
  if (!match) continue;
  const bytes = await readFile("dist-site/assets/" + name);
  assert.deepEqual(bytes, await readFile("dist-hosted-editor/assets/" + name));
  if (match[2] === ".wasm") assert.ok(WebAssembly.validate(bytes));
  resources.set("./wasm-render/" + match[1] + match[2] + "?url", "/runtime/" + name);
  await writeFile("dist/public/runtime/" + name, bytes);
}
assert.equal(resources.size, 2);
const config = {
  plugins: [{
    name: "render-resources",
    setup(builder) {
      builder.onResolve({filter: /\?url$/}, ({path}) => {
        if (!resources.has(path)) throw Error("Unknown render asset " + path);
        return {path, namespace: "render"};
      });
      builder.onLoad({filter: /.*/, namespace: "render"}, ({path}) => ({
        contents: "export default " + JSON.stringify(resources.get(path)),
      }));
    },
  }],
  format: "esm",
  jsx: "automatic",
  jsxImportSource: "@takazudo/zfb/zudo-react",
  bundle: true,
  platform: "neutral",
  target: "es2022",
  conditions: ["worker", "browser"],
  mainFields: ["module", "main"],
  loader: { ".css": "text" },
  external: ["cloudflare:workers"],
  define: {
    BUILD_SHA: JSON.stringify(sha),
    "process.env.NODE_ENV": '"production"',
  },
};
await mkdir("dist/public/styles", { recursive: true });
await mkdir("dist-hosted-editor/styles", { recursive: true });
const css = (await readdir("dist-site/assets")).filter((p) =>
  p.endsWith(".css"),
);
if (css.length !== 1) throw Error("Expected one comparison stylesheet");
for (const root of ["dist/public", "dist-hosted-editor"])
  await copyFile("dist-site/assets/" + css[0], root + "/styles/base.css");
await build({
  ...config,
  entryPoints: ["@zudo-composer/ui/composer-pack"],
  outfile: "dist/pack.mjs",
});
const { componentPack } = await import("../dist/pack.mjs");
const expected = ["callout", "card", "prose-md", "prose-p", "placeholder-box", "auto-grid", "container", "cta-button", "hero", "section-heading", "split-layout", "stack"].map(id => "ui." + id).sort();
assert.deepEqual(componentPack.manifest.components.map(c => c.id).sort(), expected);
assert.deepEqual(Object.keys(componentPack.runtime.components).sort(), expected);
const styles = await readFile("dist/public/styles/base.css", "utf8");
for (const token of [".zc-prose-md", "--spacing-hsp-md", "--color-bg", "--text-title"])
  assert.ok(styles.includes(token), token);
await writeFile("dist/manifest.json", JSON.stringify(componentPack.manifest));
for (const name of ["cms", "visitor", "mail", "initialize", "client"]) {
  const src =
    name === "initialize" ? "scripts/initialize.js" : "workers/" + name + ".js";
  await build({
    ...config,
    entryPoints: [src],
    outfile:
      name === "client" ? "dist/public/client.js" : "dist/" + name + ".mjs",
    minify: name !== "initialize",
  });
}
await cp("dist/public", "dist-hosted-editor", { recursive: true });
