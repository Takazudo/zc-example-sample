# Sample Studio

The public Worker serves https://zc-example-sample.zudolab.dev. The CMS at https://zc-example-sample-cms.zudolab.dev hosts the team console and Composer for project `zc-example-sample` and workspace `zc-example-sample-hosted`. These are production targets. Provisioning and live verification belong to the operator.

The host owns structure in `site-project.ts`, metadata bindings, and the document renderer. The [original demo](https://github.com/Takazudo/zudo-composer/tree/d76da72308d9f46046f4f20eaef0748971b67404/packages/demo-sample) supplies the initial English copy, image catalog, WebPs and tests under the repository's [MIT license](LICENSE). Keep the five files and their descriptions in `images-src` together. Once initialized, Hosted Composer owns the values and history.

## Verify locally

Use Node 26.15.0, pnpm 12.30.1, Chromium and actionlint 1.7.9. Install a Playwright browser with `pnpm exec playwright install chromium` if there is no system Chromium.

```sh
pnpm install --frozen-lockfile
pnpm exec zudo-composer generate
pnpm exec zudo-composer generate --check
pnpm check
pnpm build
pnpm test:local
pnpm test:browser
pnpm cf:check
pnpm actionlint
```

Generate only after intentional changes to host source. The check command verifies the committed result without overwriting it. Keep the seed separate and never use generation to reset live data. See the [host contract](docs/host-contract.md) and [operator guide](docs/operations.md).
