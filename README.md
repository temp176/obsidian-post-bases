# Post Bases

English · [日本語](README.ja.md)

Browse saved posts, web clippings and journal entries as social media-style cards in Obsidian Bases.
The **Posts** layout reads your existing Markdown notes and properties. You can
filter and group cards in Bases, browse images and open the original note in a
new tab. Post Bases leaves your notes and images unchanged.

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

To browse your own notes, change the filter and map your properties in the
view settings. If you write in the note body, choose **Body → Body source → Note**.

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
| Status | `status` | A single plain text value. Hidden by default. |
| Attachments | `images` | A single image or a list of images below the post text, in the order provided. |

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

You can also use file properties and formulas. For example, **Body** can display
the result of a formula that returns plain text. Text fields skip lists, numbers
and internal links.

### Card columns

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

The property selectors stay together at the top of the view settings.
Choosing **Note** for **Body source** hides the **Body** selector.
Choosing **Note body** for **Image source** hides the **Attachments**
selector. Switching back restores the previous selection. **Visibility**
only affects what appears on the card.

### Body source and length

Under **Body → Body source**, choose **Property** (default) to use the
mapped Body field, or **Note** to show the note text below the frontmatter.
**Note** works even with property defaults disabled. In **Body → Body format**, choose
**Markdown** (default) or **Plain text**. Markdown previews support simple
headings, emphasis, bullet lists, quotes, inline and fenced code, HTTP(S)
links and wiki links to existing notes such as `[[River|Profile]]`.
Nested formatting and section links are unsupported. HTML and embeds
are never executed by the preview. Images included as attachments are omitted from the text
when their markup matches. Images without a gallery slot remain as text.
**Attachments → Image source** controls the gallery independently.

Under **Body → Body lines**, choose **3**, **5** (default), **10**, **15**,
or **20** lines, or **Unlimited** to show the full body text.
**Show more** appears only when text is clipped. Select **Show less** to
collapse it again. Expanded cards stay open as you scroll within the view. Changing the body
source, hiding the body, or switching to **Unlimited** clears this state.

### Spacing and visible fields

Tags wrap across lines as needed. When a post has both tags and a status,
the status starts on the next line after the last tag.

Under **Layout → Card height**, **Natural** lets each card fit
its content. **Equal** (default) aligns the bottom edges of cards in each row.
Tags and status start at matching heights across the row. Open note and
Open source share a separate line at the bottom, with room to wrap.
Fields missing from the entire row take no space.

**Equal** also aligns text and gallery starts using the tallest collapsed
preview in that row, including **Show more**. Empty bodies take no space
when the entire row has no text. Expanding a post moves its own gallery
down while neighboring galleries keep their position. The order and number
of columns stay the same.

Under **Layout**, set **Density** to **Compact** to reduce card padding,
the gaps between cards and the spacing around text, images and controls.
Text and avatar sizes stay the same. **Normal** is the default. Turn off **Card border**
to hide the outline around each card.

Under **Visibility**, toggle the display name, username, date, avatar, body,
attachments, tags, status and source link independently. These choices keep your property
selections. If you hide every field, the
file name and **Open note** remain available.

### Tags and status

Turn on **Visibility → Show tags** or **Show status** to display them in
the footer. For example, `tags: [work, work/reading]` and `status: Saved`
show **#work** **#work/reading** and **Saved**. Select `file.tags` for
**Tags** to include tags from the note body. Repeated tags appear once,
in their original order. Commas in a single text value stay intact.
Tags and status are read-only. Use Bases filters to narrow the results.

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

For a list, Posts uses the first resolvable vault image or valid HTTPS URL
in property order. **Never** skips URLs and continues looking for a vault
image. Posts does not contact later hosts if the selected image fails.
For example, map **Avatar** to `authorIcon` for a clipping like this:

```yaml
authorIcon:
  - "https://example.org/profile.jpg"
```

**External images**
controls avatars independently of **Show attachments** and **Image source**.
In **Ask** mode, check the host and select **Load avatar once**. This only
allows the avatar on that card. **Never** and turning off **Show avatar**
prevent avatar downloads. A failed download shows a retry icon while the card has download allowance left.
Avatar and gallery downloads share the card’s download allowance.

Under **Visibility**, use **Show avatar** and **Show attachments** to hide
images without clearing the property selections. Both are on by default.
If the avatar field is assigned but no image loads, a person icon appears.
**Avatar size** ranges from 24 to 64 pixels and defaults to 40.

Under **Attachments → Image source**, choose where to find images:

- **Property** (default) uses the mapped attachment property.
- **Note body** uses images embedded in the note, in order, even when **Show body** is off.
- **Property or note body** uses the note body if the property resolves to no local images.
- **Both** lists property images first, then body images. Repeated images are kept.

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
**Retry** requests the selected image again using the card’s remaining
download allowance. Once the limit is reached, retries are disabled.
Images may be unavailable due to CORS, unsupported formats, a 15-second
timeout or download limits (10 MiB per image, 30 MiB per card).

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

Click an attachment or focus it and press Enter or Space to see the full
image. Use the arrow buttons or Left and Right keys to browse the available
images in the post. Navigation stops at the first and last image. Press
Escape or use the close button to return to the original thumbnail. The
preview reuses images already available to the card.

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
grid calculations and post indexing. Tests use simulated requests and do not
require a vault or a running copy of Obsidian.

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
11. Add four lines of text below the example note's frontmatter. Select
    **Body → Body source → Note** and **Body lines → 3 lines**. Use Tab to
    focus **Show more** and press Enter to expand the text. Press Space to
    collapse it. Switch back to **Property** to see the description again.

For faster iteration, `npm run dev` watches the source and rebuilds `main.js`
with an inline source map. After copying the updated files into the vault,
close the base, toggle **Post Bases** off and on, then reopen the base.
Stop the watcher before running `npm run build`
to type-check and produce a minified bundle.

## License and acknowledgments

Post Bases is released under the [MIT License](LICENSE).

The build configuration is adapted from the
[Obsidian sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin).
See [Third-party notices](THIRD_PARTY_NOTICES.md) for the original 0BSD license.
