# Post Bases

English · [日本語](README.ja.md)

![Obsidian 1.12.4+](https://img.shields.io/badge/Obsidian-1.12.4%2B-7C3AED?logo=obsidian&logoColor=white) [![MIT License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

Post Bases adds the **Posts** layout to Obsidian Bases. Browse your saved notes as social media-style cards.

[Install](#install-manually) · [Sample](#try-the-sample-posts) · [Properties](#card-properties) · [Body](#body-source-and-length) · [Layout](#card-columns) · [Images](#images) · [Network access](#external-images-and-privacy) · [Build](#build-from-source)

![Three sample posts with illustrations of a bay at dawn, a mountain at noon and a lake at dusk](docs/posts.png)

> [!IMPORTANT]
> **Posts loads external images automatically by default.**
>
> When a card enters view, Posts
> requests HTTPS avatars and, if the gallery uses the note body, HTTPS images
> from the hosts named in the note. This includes shared bases.
>
> Image hosts can see your IP address and the requested URL, including any query parameters.
>
> Before opening
> a Posts view, choose **Settings → Post Bases → External images → Never** to
> stay offline or **Ask** to approve individual images.

## Install manually

Use Obsidian 1.12.4 or later with the **Bases** core plugin enabled.

1. Get `main.js`, `manifest.json` and `styles.css` from the same [GitHub release](https://github.com/temp176/obsidian-post-bases/releases). If no release is available, [build from source](#build-from-source) and use those three files from the repository root.
2. Create `.obsidian/plugins/post-bases/` in your vault and copy the three files into it.
3. Reopen the vault, allow community plugins under **Settings → Community plugins** and enable **Post Bases**.
4. Choose your external image setting before opening a view.

## Try the sample posts

1. Copy the entire [FieldNotes folder](examples/FieldNotes) to the root of a test vault. The three fictional posts use only local images. Keep each PNG beside its note.
2. Open or create a base. Filter it to the `FieldNotes` folder, add a view and choose **Posts**.
3. To match the preview, sort by `published` ascending and enable **Visibility → Show tags**. The default layout shows three columns when the view has at least 920 px of usable width.
4. Select an image to enlarge it. Press Escape to return, or select **Open note** on a card to read the original.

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
| Body | `description` | Plain text with line breaks preserved. Used when **Body source** is **Property**. |
| Source | `source` | **Open source ↗** link for an absolute HTTP or HTTPS URL without credentials. |
| Avatar | `avatar` | A vault image, an HTTPS image URL, or a list of either. |
| Tags | `tags` | A tag, plain text, or a list of either. Hidden by default. |
| Favorite | `favorite` | A checkbox shown as a star. Hidden by default. |
| Status | `status` | A single plain text value. Hidden by default. |
| Attachments | `images` | A single image or a list of images below the post text, in the order provided. |

The layout skips unsupported values. URLs in the description stay plain text.
Posts does not fetch the source when drawing a card. Check the destination
before opening an external link.

Use Tab to move between controls. Press Enter to follow a source link or
Enter or Space to activate **Open note**.

### Assign properties

Open the Posts view settings to choose a property for each field. Each view saves its own selections.

- Assign `title` to **Display name** to show a note’s title. If the title is missing, the file name appears instead. Folder names distinguish notes with the same name.
- File properties and formulas work too. For example, **Body** accepts a formula that returns plain text. Text fields skip lists, numbers and internal links.
- With **Use defaults for unassigned fields** on (the default), clearing a selection restores the property in the table. Turn it off to leave fields unassigned.
- Use **Visibility** to hide fields without clearing their assignments. Even with every field hidden, the file name and **Open note** remain available.

## Card columns

Choose **Layout → Columns** in the Posts view settings. The number of cards per row
depends on the usable width of each pane. The default is **3**. Choose **1**
for a single feed or **Auto** to fit up to four columns in wide panes.

| Columns | One column | Two columns | Three columns | Four columns |
| --- | --- | --- | --- | --- |
| **1** | Always | — | — | — |
| **2** | Below 640 px | 640 px and up | — | — |
| **3** | Below 640 px | 640–919 px | 920 px and up | — |
| **4** | Below 640 px | 640–919 px | 920–1079 px | 1080 px and up |
| **Auto** | Below 800 px | 800–1199 px | 1200–1599 px | 1600 px and up |

Cards follow the Bases sort order across each row, within each group. The
tallest card sets the row height. **Image layout** controls the attachments
inside a card separately.

### Card height and spacing

Under **Layout → Card height**, choose how cards fit each row.

- **Equal** (default) aligns the text, galleries, tags, status and actions across a row. Expanding a post moves only its own gallery down.
- **Natural** lets each card fit its content.

Set **Density** to **Compact** to reduce padding and gaps without resizing text or avatars. **Normal** (default) shows icons and labels for **Open source** and **Open note**. **Compact** shows only the icons, with tooltips. Turn off **Card border** to hide the outlines.

### Tags and status

- Turn on **Visibility → Show tags** or **Show status** to display these fields in the footer. Status shares the bottom row with the links when space allows.
- Choose `file.tags` for **Tags** to include tags from the note body. Repeated tags appear once, in their original order. Commas in a single text value stay intact.

### Edit tags and status on a card

Editing is off by default. In the Posts view settings, check the **Tags** and **Status** assignments, turn on the corresponding **Visibility** switches, then open **Editing**. Each view saves these settings independently.

- **Enable tag editing** adds a small **+** button to the footer. Search for a suggestion or enter a tag such as `#日本語/notes` and choose **Create** or press Enter. **Recently used** lists up to six tags added successfully to this property during the current session. Select a tag marked × to remove it. **Save** applies the changes. **Cancel** or Esc discards them.
- **Enable status editing** makes the status selectable. Set up choices under **Status** as described below. Choose a value from the **Status** dropdown on the card to save it immediately. **No Status** removes the property. An existing value outside the list stays until you change it. In Custom mode with no choices configured, the card explains how to set them up.
- To archive posts, filter one view to exclude `archived` and another to include it. Change the status in the second view to bring a post back. Bases controls filtering, grouping and sorting. The file stays in place.

Only visible, mapped note properties can be edited. With default assignments enabled, these are `tags`, `status` and `favorite`. Missing properties are created on save. File properties (including `file.tags`), formulas, unassigned fields with defaults off and incompatible values remain read-only.

Tags must be a list of valid tag strings. Single text values are display-only. When you open the tag editor, Post Bases lists Markdown files in the vault and uses Obsidian’s metadata cache to suggest tags. It does not open each note to build this list. Suggestions for `tags` include inline tags from the vault, but edits affect only frontmatter. A custom list suggests values from that same property. New tags omit the leading `#` and ignore case for duplicates. Status accepts one text value.

Saving applies tag additions and removals to the latest list. If the status changed elsewhere, reopen the dialog to review it. Obsidian may reformat YAML, change quotes and spacing, or remove YAML comments when saving properties. The editor does not modify the note body or attachments.

### Share status choices and colors

1. Open **Settings → Post Bases → Status presets** and choose **+ Add preset**. Enter a name, use **+ Add status** to add choices, select colors and reorder rows with the arrows. Choose **Save**.
2. In each view, turn on **Visibility → Show status** and select the preset under **Status → Status preset**.
3. Under **Status → Appearance**, choose **Default** (no color), **Dot** or **Colored pill**. Each view keeps its own appearance and editing permissions. The dropdown uses the system's standard list.

Click or tap the gear beside an editable status to manage presets and choose **Use in this view** to apply one. The current preset shows **In use**. On mobile, run **Manage status presets** from the command palette, then select the preset in view settings. Reopen view settings if new choices or color controls are missing.

Choose the pencil icon and save to update all views using that preset in the vault. **Cancel** discards edits. The trash icon asks for confirmation before deletion. Plugin data (`data.json`) stores definitions. Each Base references a stable ID that survives renaming. Managing presets never changes notes.

- **Custom (this view)** is the default for existing views. Add choices individually under **Status → Status options** and choose a color for each. Switching presets preserves these settings.
- **None** and **Missing preset** (after deletion or moving a Base to another vault) show existing values as read-only. Missing references are retained.
- Status choices are trimmed and case-sensitive. Unlisted values and **No Status** keep the neutral appearance.

### Mark favorites

Turn on **Visibility → Show favorite** to see a filled star on favorites. To toggle the star on any card, also turn on **Editing → Enable favorite editing**. Both switches are off by default.

The first click on an empty star sets `favorite: true`. Click the filled star to save `false`. You can assign another checkbox such as `starred` under **Favorite**. Use a Bases filter such as `favorite == true` for a favorites view. Removing a favorite then hides the card from that view.

Use checkbox values, without quotes. Text such as `"true"` and numbers cannot be toggled. Boolean formulas and file properties can display a filled star in read-only mode. If the checkbox changes elsewhere during a save, review the current value before trying again.

## Body source and length

Choose **Body → Body source** to set the text on each card.

- **Property** (default) shows the mapped field, initially `description`, as plain text.
- **Note** shows the text below the frontmatter, even with property defaults disabled. It hides the **Body** selector. Switching back restores the previous selection.

### Body format

With **Note** selected, choose **Markdown** (default) or **Plain text** under **Body format**.

- Markdown previews support headings, emphasis, bullet lists, quotes, inline and fenced code, HTTP(S) links and wiki links to existing notes such as `[[River|Profile]]`.
- Nested formatting and section links are unsupported. The preview never executes HTML or embeds.
- Matching gallery images are omitted from the text. Other image markup stays visible. **Attachments → Image source** controls the gallery independently.

### Body lines

- Choose **3**, **5** (default), **10**, **15**, **20** or **Unlimited** under **Body lines**.
- Select **Show more** to expand clipped text and **Show less** to collapse it. Expanded cards stay open as you scroll.
- Changing the body source, hiding the body or choosing **Unlimited** clears the expanded state.

## Images

To try images, add these properties inside the frontmatter of a note. Replace
the paths with images in your vault. Keep the quotes around internal links.

```yaml
avatar: "[[Photos/profile.png]]"
images:
  - "[[Photos/river.jpg]]"
  - "[[Photos/heron.jpg]]"
```

Image properties accept internal links,
vault paths such as `Photos/river.jpg` and paths relative to the note such as
`../Photos/heron.jpg`. Supported extensions are PNG, JPG, JPEG, GIF, WebP,
AVIF and BMP. Missing files are skipped. The attachment property skips external URLs.

### Avatars

- For a list, Posts uses the first resolvable vault image or valid HTTPS URL in property order.
- **Never** skips URLs and continues looking for a local image. If a download fails, Posts does not contact later hosts.

For example, map **Avatar** to `authorIcon` for a clipping like this:

```yaml
authorIcon:
  - "https://example.org/profile.jpg"
```

- **Show avatar** and **Show attachments** are independent and on by default. Hiding either keeps its property selection.
- **Avatar size** ranges from 24 to 64 px and defaults to 40 px. A person icon appears if an assigned avatar is unavailable.
- In **Ask** mode, check the host and select **Load avatar once**. This approves only that card’s avatar. A failed download shows a retry icon while the card has allowance left.

### Gallery sources

Choose **Attachments → Image source**. Selecting **Note body** hides the **Attachments** selector. Switching back restores the previous selection.

- **Property** (default) uses the mapped attachment property.
- **Note body** uses images embedded in the note, in order, even when **Show body** is off.
- **Property or note body** uses the note body if the property resolves to no local images.
- **Both** lists property images first, then body images. Repeated images are kept.

### External images and privacy

When the gallery uses the note body, Posts looks for simple inline Markdown
images with HTTPS URLs. Set **External images** in the plugin settings for
all Posts views in this vault.

- **Ask** shows the host in each image slot. Select **Load external image**
  to fetch just that image. Rebuilding the card requires a new click.
- **Never** skips external images and hides the prompt.
- **Automatic** (default) requests images as cards enter view, including in shared bases.
  Scrolling away and back can trigger another download.

Hosts can see your IP address and the image URL, including query parameters.
Requests omit cookies and the referrer. Posts blocks redirects.
CORS restrictions or unsupported formats can prevent images from loading.

| Item | Limit |
| --- | --- |
| Image data read per image | 10 MiB |
| Image data read per card, including the avatar | 30 MiB |
| Simultaneous downloads per card | 2 |
| Timeout per image | 15 seconds |

Posts checks the size after receiving each chunk of image data, so actual
network traffic can exceed these limits.

Data read on **Retry** counts toward the same card limit. Once the card
reaches that limit, you can no longer retry.

### Image size and layout

**Attachments → Image size** sets the gallery width and the maximum width of
all cards, including cards without images. The list and galleries are centered
and shrink to fit narrower panes.

| Image size | Gallery width | Maximum card width |
| --- | ---: | ---: |
| Extra small | 120 px | 260 px |
| Small | 160 px | 320 px |
| Medium (default) | 240 px | 400 px |
| Large | 360 px | 520 px |

Single images and carousel slides use a square frame. Avatar size is independent.
External images keep their position and count while waiting, loading or after a failure.

Under **Attachments → Image fit**, choose **Crop** (default) to fill each
frame and trim the edges, or **Fit** to show the entire image with space
around it when needed. Both preserve image proportions and frame dimensions.

Under **Attachments → Image layout**, choose how to browse multiple images
in this view. A single image always appears on its own.

- **Carousel** (default) shows one image at a time. Swipe horizontally or use
  the previous and next buttons. With a button focused, press Left or Right
  to change images. The counter shows your position. The view keeps the image
  number when the same card remains in its group during a refresh.
- **Grid** shows all images together. Narrow cards stack them vertically.

### Enlarge an image

1. Click an attachment or focus it and press Enter or Space.
2. Use the arrow buttons or Left and Right keys to browse the images already available on the card. Navigation stops at the first and last image.
3. Press Escape or use the close button to return to the original thumbnail.

If a local image file cannot be displayed, a single attachment disappears.
In a set, **Image unavailable** keeps its place so you can browse the rest.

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
npm test
npm run build
```

`npm test` runs the Node.js test suite for image extraction, download limits,
grid calculations, post indexing and property editing. Tests simulate requests and note updates and do not
require a vault or a running copy of Obsidian.

The build checks the TypeScript in `src/` and bundles `src/main.ts` into
`main.js`. Obsidian provides the runtime API when it loads the plugin.

Run `npm run dev` to watch for changes during development. Stop the watcher before running `npm run build` for a production bundle.

## License and acknowledgments

Post Bases is released under the [MIT License](LICENSE).

The build configuration is adapted from the
[Obsidian sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin).
See [Third-party notices](THIRD_PARTY_NOTICES.md) for the original 0BSD license.
