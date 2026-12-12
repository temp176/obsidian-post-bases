# Post Bases

Post Bases is an Obsidian plugin in development for browsing notes as posts in Bases.
The **Posts** layout lists only Markdown notes, in the order returned by Bases.
Click a note name or focus it and press Enter or Space to open the note in a new
tab. When multiple results share a name, each one shows its folder.

## Filtering notes

Bases applies the result limit before Posts skips other file types. For example,
if the first two results are an image and a note, a limit of two shows one note.
To count only notes toward the limit, add `file.ext == "md"` to the filter
for the Posts view. Other views in the same base can still show all file types.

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
5. Enable **Bases** under **Core plugins**, then enable **Post Bases** under **Community plugins**.
6. Create a few Markdown notes, then open or create a base. Use the view menu to add a view and select **Posts** as its layout.
7. Sort by file name and check that the note names appear in the selected order without their `.md` extensions.
8. Set a filter that matches no notes. The view should show **No Markdown notes to display.** Clear the filter to restore the list.
9. Create two notes with the same name in different folders. Open each from Posts and check that the correct note opens in a new tab while the base stays open.

For faster iteration, `npm run dev` watches the source and rebuilds `main.js`
with an inline source map. After copying the updated files into the vault,
close the base, toggle **Post Bases** off and on, then reopen the base.
Stop the watcher before running `npm run build`
to type-check and produce a minified bundle.

## Acknowledgments

The build configuration is adapted from the
[Obsidian sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin).
[LICENSE](LICENSE) contains the upstream 0BSD license for those files.
