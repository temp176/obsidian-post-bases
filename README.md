# Post Bases

Post Bases is an Obsidian plugin in development for browsing notes as posts in Bases.
The **Posts** layout shows a card for each Markdown result in the order returned by
Bases. Select **Open note** to open the original note in a new tab. Notes with
the same file name include their folder in the label.

## Card properties

All properties are optional. To try the default mapping, put this frontmatter at the start of
a new Markdown file.

```yaml
---
author: River
username: river
published: 2026-01-15T09:30:00
description: |-
  The trail was quiet this morning.
  We spotted a heron by the river.
source: "https://example.com/"
---
```

| View setting | Default property | How it appears |
| --- | --- | --- |
| Display name | `author` | Plain text. Falls back to the file name if missing or blank. |
| Username | `username` | Plain text with one leading `@`. You can include the prefix or omit it. |
| Published | `published` | Date, date and time, or plain text. |
| Body | `description` | Plain text with line breaks preserved. The Markdown body below the frontmatter is not used. |
| Source | `source` | **Open source ↗** link for an absolute HTTP or HTTPS URL without credentials. |

The layout skips unsupported values. URLs in the description stay plain text.
Posts does not fetch the source when drawing a card. Check the destination
before opening an external link.

Use Tab to move between controls. Press Enter to follow a source link or
Enter or Space to activate **Open note**.

## Customize a view

Open the **Posts** view settings and select a property for each field you want
to change. Each view saves its own choices. For a journal, turn off **Use defaults
for unassigned fields** and choose `title` for **Display name**, `date` for
**Published** and `summary` for **Body**. Leave **Username** and **Source**
unassigned to hide them.

With defaults on (the initial setting), clearing a selection restores the
default property for that field. If you select `title` and a note has only
`author`, the card shows the file name. Defaults apply only to unassigned fields.
With defaults off and all selections cleared, every card shows its file name
and **Open note**.

File properties and formulas must return a supported value for the selected
field. For example, use a formula that returns plain text for **Body**.
Lists, numbers and internal links are skipped.

## Filtering, sorting and grouping

Use the standard Bases controls to sort results and group them by a property
such as `status`. Posts keeps the order of the groups and the cards within them.
Groups without Markdown notes are hidden. In a grouped list, missing values
appear under **No value**. If the only group has no key, Posts omits the heading.
When no Markdown notes remain, Posts shows **No Markdown notes to display.**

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
6. Create one note with the example above and one without properties. Open or create a base, add a view and select **Posts** as its layout.
7. Check that the example shows **River**, **@river**, a timestamp, two lines of text and **Open source ↗**. The other card should show its file name and **Open note**.
8. Change the example's `source` to `../post`. The source link should disappear while **Open note** remains available.
9. Sort by file name and check the card order. Set a filter that matches no notes. The view should show **No Markdown notes to display.** Clear the filter to restore the cards.
10. Create two notes with the same name in different folders. Use **Open note** on each card and check that the correct note opens in a new tab while the base stays open.

For faster iteration, `npm run dev` watches the source and rebuilds `main.js`
with an inline source map. After copying the updated files into the vault,
close the base, toggle **Post Bases** off and on, then reopen the base.
Stop the watcher before running `npm run build`
to type-check and produce a minified bundle.

## Acknowledgments

The build configuration is adapted from the
[Obsidian sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin).
[LICENSE](LICENSE) contains the upstream 0BSD license for those files.
