# Sample Studio host contract

## Installed host

The three root Git specifications in package.json are immutable. The UI handoff is the revision recorded by the pinned Composer source. Check those handoffs again and repeat the clean install, Worker, browser and dry-run suites before changing any pin. No local pack is used. The external UI provides all twelve manifest and runtime entries, including ProseMd, through its public composer-pack export. The host exports its document renderer.

The build verifies the compiled provider stylesheet and the WASM and module glue emitted by both the independent site and hosted editor builds. The esbuild plugin resolves the browser module's URL imports to those exact resources. The public Worker sends the host document, including the server-rendered Markdown fallback. The client activates only ProseMd through the installed pack. The CMS loads the same client with its own access checks and preserves the renderer's field targets. Neither Worker evaluates source or dynamically compiles WASM.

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

The workflow extracts the pinned original package in a separate directory, frozen-installs the host dependencies and builds the untouched static data. Set SAMPLE_REFERENCE_DIST to its dist-site directory for local comparison. Otherwise the test compares with this checkout's static build. Results under test-results/browser contain paired screenshots and computed metrics. Editor states under test-results/editor use isolated synthetic mail, D1 and R2. Review both widths and the split layout on either side of 768px. The pinned team console localizes to Japanese or English. The hosted editor still uses English controls pending the upstream localization work.
