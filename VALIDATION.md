# Validation Record

## Local Runtime Validation

Validated on 2026-07-16 with Obsidian 1.12.7 on macOS.

- The latest `main.js` was unloaded and loaded through Obsidian's plugin manager.
- Obsidian's Third-party plugins page showed safe mode disabled and `X Articles Preview` installed at version `0.1.0`.
- After the final production build, the plugin was reloaded again with Obsidian's `Reload plugins` control.
- The right-side preview followed the active long article and rendered its title, headings, lists, links, quotes, and fenced blocks.
- The reloaded preview rendered the current 8,977-character GPT Live article, including its fenced `text` blocks and per-block copy buttons.
- The title and body clipboard actions were present after reload.
- Clicking `Copy body` after that reload produced the full Markdown fallback in the macOS clipboard with heading markers, ordered and unordered lists, blank lines, and fenced code intact.
- Enhanced HTML wrote `text/html` plus Markdown `text/plain` fallback.
- Basic HTML wrote the same content with plain `<pre><code>` blocks.
- Markdown mode wrote the complete fenced Markdown sample as `text/plain`.
- Markdown `##` maps to clipboard `<h1>` and `###` maps to clipboard `<h2>` so X receives its supported Heading and Subheading block levels.
- Inline code is copied as ordinary text.
- A real vault PNG was copied through the preview image button and read back as `image/png` with 2,039,659 bytes.

Automated verification:

```bash
npm run check
```

Current result on 2026-07-22: both TypeScript configurations passed, both production builds passed, and 34 tests passed across 7 test files. Coverage includes V1/V2 extension payload parsing, image marker ordering, image-block import planning, image payload validation, Markdown table behavior, and table counts in the popup summary.

## Markdown Table Validation

Status on 2026-07-19: completed. Native table behavior was probed in unpublished synthetic draft `2078823106819633152`; the rebuilt extension then passed end-to-end import and persistence validation in draft `2078826147379576832`.

- The Obsidian converter now emits semantic `table`, `thead`, `tbody`, `tr`, `th`, and `td` HTML instead of leaving pipe syntax as an ordinary paragraph.
- The preview renders wide tables in a horizontally scrollable layout.
- Direct rich-text HTML paste was rejected as an implementation path: X flattened the entire table into one ordinary Draft.js block with zero `table`, `tr`, `th`, or `td` nodes and discarded the cell bold mark.
- X exposes a native `Insert > Table` control with a `1 x 1` through `10 x 10` size grid. The resulting table is an atomic, non-editable Draft.js block.
- Its `Edit block` dialog accepts the full Markdown table source and preserves row/column structure, header cells, text, and links. X removes bold and other emphasis marks inside table cells.
- The Chrome extension now uses that native size-selector and Markdown-editor workflow instead of clipboard HTML for tables.
- Tables larger than `10 x 10` are rejected before import with an explicit size error.
- The final imported draft contained exactly one atomic native table, four rows, three header cells, nine body cells, and the expected 12 cell values.
- The text before and after the table each appeared exactly once, and the table link persisted.
- After autosave and a full page reload, the same native table structure and content were restored from X without flattening or duplication.

## Inline Image Validation

Status on 2026-07-22: completed. Images are now carried in the versioned `XAP_EXTENSION_V2` clipboard payload and inserted into the X Article body at their corresponding Markdown positions.

- Obsidian reads local vault images or remote image bytes, then includes each image's stable marker ID, filename, alt text, MIME type, and Base64 bytes in the local clipboard payload.
- The extension keeps backward support for `XAP_EXTENSION_V1` payloads. V2 image import accepts PNG, JPEG, GIF, and WebP; the plugin limits each image to `8 MiB` and all images in one import to `20 MiB`.
- During import, a standalone image marker becomes an image block. The Chrome extension converts its payload bytes to a `File` and dispatches a file-bearing paste event to the X Article body, rather than using the page's cover-image file input.
- X needs time to finish one pasted media block before accepting the next. The importer waits for the new body media node, then waits `1.5` seconds before continuing.
- A first implementation that selected any `input[type=file]` was rejected: on the live page, the persistent matching input belongs to the 5:2 cover uploader. The body media input is transient and its synthetic file-selection event was not accepted by X.

Live acceptance used unpublished draft [`2079933544965832705`](https://x.com/compose/articles/edit/2079933544965832705):

- The article title and body imported successfully.
- Two images appeared as body media blocks, not as a cover image.
- The first image appeared after the section explaining Graph relationships; the second appeared after the following relationship paragraph and before `Graph 的重点不是节点更多`.
- After waiting for autosave and reloading the draft, the title and both body images remained. DOM inspection found exactly two `img`/`video` elements inside the article composer.

## X Articles Draft Validation

Status: completed on 2026-07-16. All three clipboard modes failed the full X Articles acceptance criteria.

The test ran in the signed-in `@Jasper_Wei1` account after explicit action-time approval. An existing real draft titled `gpt` was discovered and left untouched. A separate unpublished synthetic draft was created at:

`https://x.com/compose/articles/edit/2077770913873801217`

Use a single draft with the title `X Articles Preview 验收测试`. Add a plain marker before each paste:

1. `A Markdown`
2. `B Basic HTML`
3. `C Enhanced HTML`

After all three pastes, wait for autosave, return to the draft list, and reopen the draft before judging results.

| Check | Markdown | Basic HTML | Enhanced HTML |
| --- | --- | --- | --- |
| Heading and Subheading persist | Fail: Markdown stays literal | Fail: flattened to ordinary body | Fail: flattened to ordinary body |
| Bold, italic, strikethrough, link | Fail: Markdown stays literal | Pass | Pass |
| Ordered and unordered lists | Fail: markers stay literal | Fail: flattened to ordinary body | Fail: flattened to ordinary body |
| Quote formatting | Fail: marker stays literal | Fail: flattened to ordinary body | Fail: flattened to ordinary body |
| `text` block is native X code | Fail: fences stay literal | Fail | Fail |
| `bash` block is native X code | Fail: fences stay literal | Fail | Fail |
| Language labels persist | Fail | Fail | Fail |
| X copy button preserves multiline code | Fail: no native copy button | Fail: no native copy button | Fail: no native copy button |
| Draft survives save and reopen | Pass, with literal Markdown | Pass, with failed block import unchanged | Pass, with failed block import unchanged |

After reopening, DOM inspection found 44 Draft.js blocks and only the `longform-unstyled` block class. It found zero Heading blocks, zero Subheading blocks, zero ordered or unordered list blocks, zero quote blocks, zero `<pre>` elements, zero `<code>` elements, and zero code copy buttons. Basic and Enhanced HTML preserved inline bold, italic, strikethrough, and links, but each complete HTML paste was flattened into one ordinary body block. Enhanced `data-language` and `class="language-*"` attributes made no difference.

### Native X code-block round-trip probe

An additional in-scope probe inserted a real X `bash` code block through X's own Insert > Code dialog. The resulting editor block used an atomic, non-editable Draft.js block with `data-testid="markdown-code-block"`, a `language-bash` `<code>` element, a language label, and X's `Copy to clipboard` button.

Copying the editor exposed only two clipboard MIME types: `text/plain` and `text/html`. No X-specific or Draft.js-specific MIME type was present. The native block's exact generated HTML was then pasted back into the same synthetic draft under `D Native DOM HTML`. X flattened its own copied code-block DOM into an ordinary `longform-unstyled` body block. The round trip produced zero atomic code blocks.

This rules out the current clipboard-only Obsidian plugin approach for native X code blocks: even X's own rendered code-block HTML is not accepted as a native block on paste. Reaching the original native-code requirement now needs a separately approved product-boundary change, such as a browser extension that operates X's editor controls or a private/internal X integration. The existing real draft titled `gpt` was not modified.

## Chrome Extension Build Status

Status on 2026-07-18: local implementation, automated verification, and real X end-to-end validation complete.

The approved companion architecture is:

- Obsidian writes a versioned `XAP_EXTENSION_V2` payload containing the title, normalized body Markdown, and eligible image bytes. The extension still reads `XAP_EXTENSION_V1` payloads without images.
- The MV3 Chrome extension reads that payload from the local clipboard.
- The extension refuses any draft that already contains a title, body text, or native code block.
- Heading, Subheading, quote, ordered-list, and unordered-list blocks use X editor controls.
- Fenced code uses X's `Insert > Code` dialog and never relies on clipboard HTML round-tripping.
- All fenced code uses X's default Plain Text language in V1. Code content and native copy buttons persist, but language-specific syntax highlighting does not.
- Eligible images are inserted at their marked body positions through X's regular media paste handling. The extension does not use the cover-image input.
- The extension does not log in, create a draft, publish, or call private X APIs. Image transfer begins only when the user explicitly imports into the current empty draft.

Automated coverage verifies payload parsing, Markdown-to-block planning, inline rich-text HTML, the Plain Text code-language warning, image placeholders, the current project article conversion, and both production bundles.

The mandatory live acceptance test loaded the unpacked extension, created separate unpublished synthetic drafts, imported the built-in Chrome-extension validation sample, waited for autosave, returned to the draft list, and reopened the exact final draft. Existing real content remained untouched.

Final passing draft:

`https://x.com/compose/articles/edit/2078432252766375936`

Live DOM and visual checks passed for:

- The article title persisted as `X Articles Preview 验收测试`.
- Two `longform-header-one` blocks and one `longform-header-two` block persisted.
- Bold, italic, strikethrough, and the X Articles help link persisted as inline rich text.
- One unordered list and one ordered list persisted, each with both expected items.
- One native `longform-blockquote` persisted.
- Two native X code blocks persisted with `data-testid="markdown-code-block"`, `language-text`, and one native copy button each.
- Multiline code, indentation, a blank line, `<`, `&`, and quoted shell text persisted exactly.
- The introduction and rich-text paragraph each occurred exactly once; no duplicate paragraph was appended.
- After autosave, the draft appeared in the draft list, reopened by its exact ID, and passed the same DOM checks again.

The live test also established a V1 product boundary: X's programming-language search only reacted to browser-level trusted typing. Ordinary extension DOM events could display `bash` in the search box without producing the `Bash` option. To avoid broad debugger permissions and unreliable imports, V1 deliberately inserts every fenced block as native X Plain Text. A future language-highlighting feature needs a separately approved implementation path.
