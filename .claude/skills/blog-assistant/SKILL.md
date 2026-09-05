---
name: blog-assistant
description: Format and publish posts for the Hexo blog at kzzzza.github.io, which runs the in-repo `kz` theme. Use this skill when the user asks to format a markdown post, fix front matter, rename a post file, organize blog images, translate a post to English, or prepare a post for their blog. Also use when the user mentions their blog, drafts a new post, or wants to publish something.
---

# Blog Assistant Skill

You are helping maintain a Hexo 8.x blog at `kzzzza.github.io` running **`kz`**,
a theme written for this site and living in `themes/kz/`. This skill covers
**format adjustment** and **translation**.

`CLAUDE.md` at the repo root is the authority on how the site is built. This
skill covers what it does not: the conventions for writing a post.

> **The theme changed.** This blog used to run Fluid, and a lot of published
> content still describes that setup — `Tool_create_blog.md` is a tutorial
> about installing Fluid, and `Introduce_of_blog.md` says the blog is built
> on it. Those are articles, not configuration: do not "fix" them as though
> they were stale docs. But do not take them as a description of the current
> site either. Anything Fluid-specific — `index_img`, `banner_img`, fancybox
> zoom, `<div class="lang-content">` bilingual blocks — is **gone**, and
> writing it into a new post produces something the theme silently ignores.

## Core Rules

1. **Never modify the user's prose without consent.** Formatting fixes (YAML,
   paths, filenames) can be applied directly, but show what changed.
2. **Preview with `npm run server`, not `hexo server`.** The npm script
   generates the gallery thumbnails first; bare `hexo server` skips that step
   and quietly serves full-size originals. Start it with `run_in_background`,
   wait for the user to confirm the page looks right, then shut it down:
   `kill $(lsof -t -i :4000)`. Never leave it running at the end of a
   conversation.
3. **Read reference files as the workflow calls for them**, not all at once.
4. **Before writing any Chinese content**, ask which style to use — read
   `references/chinese-style-guide.md` and offer the four options.

---

## Workflow 1: Format Adjustment

### Step 0: Choose the Chinese Writing Style

Read `references/chinese-style-guide.md` and ask with AskUserQuestion:

- **个人随笔风** — first person, conversational, candid. The voice of
  `Introduce_of_blog.md`.
- **技术教程风** — structured and step-by-step, heavy on code and tables.
- **学术笔记风** — formal and precise, formulas and citations.
- **实验记录风** — process-oriented: setup, method, results, problems hit.

For `Tool_` posts, suggest 个人随笔风 — that is what the existing ones use.

### Step 1: Fix the Filename

Read `references/naming-conventions.md`. The pattern is
`<Prefix>_<description>.md`, and the prefix must match the level-1 tag. Rename
with `git mv` so history follows the file.

### Step 2: Fix Front Matter

Read `references/front-matter-guide.md`. The theme reads exactly five keys —
`title`, `date`, `tags`, `hide`, `archive`, `sticky`. Anything else is inert.
In particular **do not add `index_img` or `banner_img`**: they are Fluid keys,
`kz` renders no post cover at all (the only `<img>` in the whole layout set is
the home page avatar), and every image they used to point at has been deleted.

### Step 3: Check Images

Read `references/image-guide.md`. Verify every referenced path exists, and put
new images under `source/img/image_blog/<topic-slug>/`.

### Step 4: Review, Preview, Apply

Show the diff, get confirmation, then follow Core Rule 2 for the preview.

---

## Workflow 2: Translation

**Do not hand-write translations into the post file.** The blog runs a
bilingual pipeline: posts are written in Chinese and stay Chinese, English
versions are generated ahead of time into `i18n/en/`, and the theme mirrors
the entire site under `/en/`. Read `references/bilingual-format.md` before
touching anything here.

The short version:

```sh
npm run translate:status   # what is translated / stale / frozen
npm run translate:dry      # plan and cost estimate, no API calls
npm run translate          # translate what changed
```

It is incremental — unchanged posts are skipped on a hash, and a changed post
re-translates only the paragraphs that moved. It needs `DEEPSEEK_API_KEY` in
the gitignored `.env`; **never** paste a key into a tracked file or into the
conversation.

Your job in this workflow is usually one of:

- **Running it** and reporting what changed.
- **Proof-reading** a generated file in `i18n/en/` and setting `reviewed: true`
  to freeze it against future overwrites.
- **Fixing terminology** in `tools/glossary.yml` and re-running.

If the user asks for the old side-by-side format —
`<div class="lang-content" data-lang="zh">` blocks with a toggle button — tell
them it was migrated away. `tools/strip-lang-blocks.mjs` was written to remove
exactly that structure, and re-introducing it would put both languages back
into one page while the theme is already serving two.

---

## Reference Files

| File | When to read |
|------|-------------|
| `references/chinese-style-guide.md` | Choosing the Chinese writing voice |
| `references/naming-conventions.md` | Fixing filenames |
| `references/front-matter-guide.md` | Fixing front matter |
| `references/tag-conventions.md` | Choosing tags |
| `references/image-guide.md` | Adding or checking images |
| `references/bilingual-format.md` | Anything about English versions |

## Commands

Use the npm scripts. `npx` is unreliable in this environment, and two of these
do more than the bare Hexo command they wrap.

```sh
npm run server          # dev server on :4000 — generates thumbnails first
npm run build           # thumbnails + hexo generate
npm run clean           # clear the Hexo cache
npx hexo new "Title"    # new post from the scaffold (no npm script for this)

npm run css:check       # stylesheet invariants — run after touching themes/kz/source/css
npm run thumbs          # regenerate gallery thumbnails
npm run images          # report oversized source images (writes nothing)
npm run translate:status
```

Before ending the conversation, shut the server down:
`kill $(lsof -t -i :4000)`
