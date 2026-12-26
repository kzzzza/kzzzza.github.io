# Amber RSS Reader

Desktop-only native reader for the Notes vault. No npm runtime dependencies or cloud reader account. The plugin contacts only the HTTP(S) feed, original-article and image addresses requested by the reader. No AI calls, translation, telemetry or publication.

## Build and install

Run `python3 build.py`, then copy `manifest.json`, `main.js`, and `styles.css` into `<vault>/.obsidian/plugins/amber-rss-reader/`. Enable **Amber RSS Reader**. Use the Notes navigation RSS icon or command **Amber RSS Reader: 打开订阅阅读**. The Amber workspace setup script installs it in new Notes vaults, including the `none` third-party-plugin profile. Existing vaults need the manual installation and updated native-home plugin; never overwrite their runtime data.

## Use

- Add the actual RSS/Atom URL with `+`. Name can be blank; grouping is optional. Settings opens subscription management and OPML import/export. Import merges by exact normalized URL without deleting current subscriptions. Removing a feed requires confirmation; saved notes remain.
- The reader opens once in the central area. Choose unread/all/starred, a feed or group, or search cached content. Clicking an article marks it read. Toolbar buttons toggle unread/favorite, save a note, save with images, extract full text, open in Obsidian or use the external browser.
- Notes are created only on explicit save, in `RSS/收藏/YYYY-MM-DD Title.md`, with `rss_id`, source, author and publication date. Duplicate saving opens the saved note; identity can be recovered from frontmatter after a rename or move. Existing notes are never silently overwritten.
- Images stay remote by default. Save-with-images downloads up to 30 PNG/JPEG/GIF/WebP files, each at most 15 MB, into `RSS/收藏/素材/<note-name>-<identity>/`. Collision-safe paths and relative Markdown references are used. Failed or unsupported downloads retain their remote links. Raw downloaded bytes are preserved. Already saved notes open as-is rather than being re-imported.
- Full text extraction is best-effort for semantic article/main content; JavaScript-only, login-only, paywalled or unusual sites may need the original page. No cloud extraction service is used. Feeds without a full-text body may show only summaries. Images are remote and require a connection unless saved locally.

## Storage and limits

`data.json` stores subscriptions and reading/favorite/saved-note states. `cache.json` stores disposable article content. Both are inside the plugin directory, outside the visible note tree. They are private runtime files: never export them into the public template. Writes are serialized and replaced through temporary files. Invalid settings stop plugin initialization without overwriting the original. A damaged cache is backed up before rebuilding. Restore the whole private plugin directory from your own vault backup to restore subscriptions and reading state.

The plugin shows cached content immediately, updates shortly after app layout is ready and every 30 minutes **while Obsidian is running**, and also supports manual refresh. Up to 200 feeds, 3 concurrent requests, 15 seconds per request including redirects, 5 redirects, 5 MB per feed/page, 200 cached articles per feed and 5,000 total articles (favorites exempt from eviction). Individual article bodies are limited to 50,000 characters. Old non-favorite content can be evicted; reading-state identities remain. The list shows the first 500 matches; narrow searches or feeds for more. Feed credentials and non-HTTP(S) links are rejected. Subscriptions require the actual feed URL; automatic homepage discovery is not included in this version.

Feed HTML is copied through an element/attribute allowlist, scripts/embeds are discarded, links are limited to HTTP(S), and images load lazily without a referrer. Imported notes neutralize executable code fences, inline Dataview expressions, wiki transclusions and Templater delimiters. This is selective import, not an automatic archive. Third-party Obsidian plugins may interpret their own text conventions; review imported material before running automation over it.

## Verification

`node --test core.test.js network.test.js` verifies URL/path handling, deduplication and retention, OPML escaping, imported Markdown, response bounds, redirect and cancellation. `browser.test.js` exports an additional DOM test suite intended to run with `feed.js` exports, Node's assert and the Obsidian document. It covers RSS, Atom, OPML, malformed XML and safe rendering. A temporary local fixture can be used for end-to-end verification without subscribing to real accounts.

Article titles, metadata, body text and code blocks support native text selection and copying. This overrides the non-selectable UI inherited by Obsidian custom views only within the article content.
