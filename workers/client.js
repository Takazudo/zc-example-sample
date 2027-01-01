import { componentPack } from "@zudo-composer/ui/composer-pack";
import { mount } from "@takazudo/zfb/zudo-react/client";
import { h } from "@takazudo/zfb/zudo-react";

// Keep the host's server-rendered page and its preview targets. Only ProseMd
// needs browser activation, where its WASM renderer and sanitizer are available.
const prose = componentPack.runtime.components["ui.prose-md"].component;
for (const raw of document.querySelectorAll(".zc-prose-md--pending > pre.zc-prose-md-raw")) {
  const root = raw.parentElement;
  const markdown = raw.textContent;
  root.removeAttribute("class");
  root.setAttribute("data-zfb-island-skip-ssr", "SampleProse");
  root.setAttribute("data-zfb-transport", "json/1");
  root.setAttribute("data-zfb-protocol", "zudo-react/1");
  root.setAttribute("data-zfb-build", "sample");
  const Root = Object.assign(() => h(prose, { markdown }), { displayName: "SampleProse" });
  root.replaceChildren();
  if (!mount(h(Root, null), root, {
    identity: { component: "SampleProse", build: "sample" },
  })) throw Error("Could not activate Sample Studio Markdown");
}
