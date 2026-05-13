# Bilingual Format Guide

This blog uses a custom bilingual display system for Chinese/English posts.

## HTML Structure

Bilingual posts wrap content in two `<div>` blocks:

```html
<div class="lang-content" data-lang="zh">

[Chinese Markdown content here...]

</div>

<div class="lang-content" data-lang="en">

[English Markdown content here...]

</div>
```

## Critical Rules

1. **Blank lines are mandatory**: There must be a blank line between the opening `<div>` tag and the first line of Markdown content, AND between the last line of Markdown content and the closing `</div>` tag. Without these blank lines, the Markdown renderer may fail to parse the content.

2. **Both blocks must be present**: Every bilingual post needs both `data-lang="zh"` and `data-lang="en"` blocks. The zh block comes first.

3. **The opening `<div>` and closing `</div>` must be at the start of their own lines**, not indented and not on the same line as content.

4. **No other HTML should wrap these divs** — they are direct children of the post body.

## How It Works

- **CSS** (`/source/css/lang-toggle.css`): Hides `[data-lang="en"]` by default (`display: none`). Styles the toggle button.
- **JS** (`/source/js/lang-toggle.js`): On page load, shows Chinese content. Creates a floating "EN" button at the bottom-right. On click, swaps visibility between zh/en blocks and filters the TOC sidebar to show only headings for the active language.
- **Config requirement**: `markdown.render.html: true` in `_config.yml` — this makes the HTML divs work inside Markdown.

## Front Matter for Bilingual Posts

The `title` field keeps the Chinese title. There is no separate `en_title` field. Example from `Introduce_of_blog.md`:

```yaml
---
title: 关于Blog
tags: []
...
---
```

## Real Example

See `Introduce_of_blog.md` and `Note_learn_rl.md` for working bilingual posts. The `demo.md` file has the empty template structure.

## TOC Behavior

The JS filters the Table of Contents sidebar: when viewing Chinese, TOC entries for English headings are hidden, and vice versa. This means **both language blocks should use the same heading hierarchy** (same number and level of headings in the same order) for the TOC to work correctly in both languages.
