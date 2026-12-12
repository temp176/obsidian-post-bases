# Post Bases

Post Bases is an Obsidian plugin in development for browsing notes as posts in Bases.
The current build only verifies that Obsidian can load and unload the plugin.
The Posts view is still in development.

## Build from source

Use Node.js and npm. The initial build was tested with Node.js 26 and npm 11.
Run these commands in the repository root.

```sh
npm ci
npm run lint
npm run build
```

The build checks the TypeScript in `src/` and bundles `src/main.ts` into
`main.js`. Obsidian provides the runtime API when it loads the plugin.

## Test in a development vault

1. Create an empty vault in Obsidian 1.12.4 or later. Use a separate vault for development.
2. Create `.obsidian/plugins/post-bases/` inside that vault.
3. Copy `main.js`, `manifest.json`, and `styles.css` into that folder.
4. Reopen the vault and go to **Settings → Community plugins**. Enable community plugins in the development vault.
5. Toggle **Post Bases** on, off, and on again. The toggle should follow each change without a load error. No new controls appear yet.

For faster iteration, `npm run dev` watches the source and rebuilds `main.js`
with an inline source map. Copy the updated files into the vault and reload
the plugin after each change. Stop the watcher before running `npm run build`
to type-check and produce a minified bundle.

## Acknowledgments

The build configuration is adapted from the
[Obsidian sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin).
[LICENSE](LICENSE) contains the upstream 0BSD license for those files.
