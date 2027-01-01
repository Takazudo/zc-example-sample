import { renderDocument } from "../host-document";
import { plan, identity } from "./publication";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405 });
    if (["/client.js", "/styles/base.css"].includes(pathname) || pathname.startsWith("/runtime/"))
      return env.FILES.fetch(request);
    const data = await env.PUBLISHED.fetch(
      "https://published.internal" + pathname,
    );
    if (!data.ok || pathname.startsWith("/uploaded-assets/")) return data;
    const { route, version, pins, providers } = await data.json();
    const project = structuredClone(plan.project);
    project.providers.content[0].entries = providers[0].entries;
    const html = await renderDocument({
      purpose: "visitor",
      route,
      project,
      identity: { ...identity, revision: version, pathname },
      targets: [],
      assetPins: pins,
    });
    const document = html
      .replace("<body>", '<body><div class="site-root"><a class="site-root__skip" href="#main-content">Skip to main content</a><main class="site-root__main" id="main-content" tabindex="-1">')
      .replace("</body>", '</main></div><script type="module" src="/client.js"></script></body>');
    return new Response(request.method === "HEAD" ? null : document, {
      headers: {
        "content-type": "text/html;charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'",
        "x-content-type-options": "nosniff",
      },
    });
  },
};
