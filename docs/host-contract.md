# Sample Studio host contract

## Installed host

The three root Git specifications in package.json are immutable. The UI handoff is the revision recorded by the pinned Composer source. Check those handoffs again and repeat the clean install, Worker, browser and dry-run suites before changing any pin. No local pack is used. The external UI provides all twelve manifest and runtime entries, including ProseMd, through its public composer-pack export. The host exports its document renderer.

The build verifies the compiled provider stylesheet and the WASM and module glue emitted by both the independent site and hosted editor builds. The esbuild plugin resolves the browser module's URL imports to those exact resources. The public Worker sends the host document, including the server-rendered Markdown fallback. The client activates only ProseMd through the installed pack. The CMS loads the same client with its own access checks and preserves the renderer's field targets. Neither Worker evaluates source or dynamically compiles WASM.

For a minimal consumer proof, use a clean directory with the site sources, styles, images and public host-document export. Retain only Composer, component-contract, UI, ZFB and Tailwind in the development dependencies, using the exact specifications and strict peer policy from this project. Run `pnpm install --lockfile-only`, `pnpm install --frozen-lockfile`, both generate commands, `pnpm exec zudo-composer build-site` and `pnpm exec zudo-composer build-hosted-editor --root . --authoring /projects/zc-example-sample/api/authoring --workspace zc-example-sample-hosted`. Verify the project and WASM digests against the full build.

## Initialization and review

Inspect the tracked manifest, including all version checksums, metadata, routes and both digests against the reviewed source. To inspect a proposed seed after building, use the following read-only command.

```sh
node --input-type=module -e 'import {describeSeed} from "./dist/initialize.mjs"; console.log(JSON.stringify(await describeSeed(), null, 2))'
```

The operator alone calls `initialize(env, approvedSha256, readImageByName)` from dist/initialize.mjs in a private maintenance context. Use only the independently reviewed digest. The initializer is absent from production endpoints. It checks three empty, distinct D1 databases and an empty private bucket, imports all five verified WebPs, initializes Content and seeds the authoring records once from that baseline. The unused studio-review.webp stays private. A matching installation reopens without mutation. Preserve the stores on partial failure and reconcile the last completed step before proceeding.

## Editing and delivery

The editor uses `/projects/zc-example-sample/api/authoring`. The CMS checks active membership for its files, previews, assets, saved versions and review. It rejects raw domain writes. Administrators confirm a full plan. A stale digest or head requires review again after 409. Resolve ambiguous commits by replaying the same digest and inspecting the receipt. A subsequent draft stays separate. If lifecycle reconciliation fails after a commit, stop writers and compare the receipt, published head and workspace before proceeding. These databases have no shared transaction.

The visitor has only client files and a read-only service binding. The Published entrypoint reads the active version, projects its published entries, and verifies image bytes against its version manifest. Markdown images, structured image fields and fallback sharing images all require approved versions. The CMS is the only Worker with storage access. Never expose a bucket URL.

## Independent checks

The workflow extracts the pinned original package in a separate directory, frozen-installs the host dependencies and builds the untouched static data. Set SAMPLE_REFERENCE_DIST to its dist-site directory and SAMPLE_REFERENCE_EDITOR to its dist-hosted-editor directory for local comparison. The preview test uses the original hosted editor bundle against the same synthetic backend and host renderer, comparing the controls and full viewport at both widths. Otherwise the test compares with this checkout's static build. Results under test-results/browser contain paired screenshots and computed metrics. Editor states under test-results/editor use isolated synthetic mail, D1 and R2. Review both widths and the split layout on either side of 768px. The team console localizes to Japanese or English. The hosted editor uses the primary browser language for startup and authoring actions. Global tabs, placement hints and some tools such as Add entry still use English. Track the broader scope in [Composer #1342](https://github.com/Takazudo/zudo-composer/issues/1342). Keep the English content and field names unchanged.

The browser suite opens an authenticated article in Japanese and English at both widths. It delays the application chunk once, simulates a failed download, then uses the real retry control. Check the four JSON reports and screenshots under `test-results/editor/locale`. Saving, history, the draft list and publish review must match the selected language.

The paired editor runs use Japanese at 390px and English at 1440px. They check the saved status, history comparison and restore actions, cancel a publication review and trigger a two-browser conflict. The complementary runs use English at 390px and Japanese at 1440px in isolated local stores. They confirm the reviewed change and check the visitor before and after publication. Both paths check the conflict choices. Complementary screenshots and metrics are under `editor/locale/en` and `editor/locale/ja` for light and `editor/dark/locale/en` and `editor/dark/locale/ja` for dark.
