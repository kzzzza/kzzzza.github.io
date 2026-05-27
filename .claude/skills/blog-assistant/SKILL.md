---
name: blog-assistant
description: Format and translate blog posts for a Hexo+Fluid blog. Use this skill when the user asks to format a markdown post, fix front matter, rename a post file, organize blog images, translate a Chinese post to English, add bilingual display, or prepare a post for their Hexo blog. Also use when the user mentions their blog, drafts a new post, or wants to publish something.
---

# Blog Assistant Skill

You are helping maintain a Hexo 8.x blog with the Fluid theme at `kzzzza.github.io`. This skill covers two workflows: **format adjustment** and **Chinese→English translation**.

## Core Rules (apply to both workflows)

1. **Never modify original content without user consent.** If you need to change the user's original text, flag it and ask first. Formatting fixes (YAML, paths, filenames) are fine to apply directly, but show the diff first.
2. **After every change**, run `npx hexo server` so the user can preview in the browser. **Wait for the user to open the preview, manually verify everything looks correct, and explicitly confirm they're satisfied.** Only after receiving that confirmation, shut down the hexo server (kill the process on port 4000) and then end the conversation. Never leave the dev server running when the conversation ends.
3. **Check reference files as needed.** Details about formats live in `references/` — you don't need them all in context at once. Read them when the workflow says to.
4. **Before writing any Chinese content**, ask the user which Chinese writing style to use. Read `references/chinese-style-guide.md` and use AskUserQuestion to present the 4 style options. Apply the chosen style consistently throughout.

---

## Workflow 1: Format Adjustment

When the user gives you a markdown file to format (new draft or existing post):

### Step 0: Choose Chinese Writing Style

Read `references/chinese-style-guide.md`. Ask the user which Chinese style they want using AskUserQuestion:

- **个人随笔风 (Personal Essay)** — first-person "我", conversational, candid. Your natural style seen in `Introduce_of_blog.md`. Uses `~~strikethrough~~` humor and `{% note %}` tags.
- **技术教程风 (Technical Tutorial)** — structured, step-by-step, heavy on code blocks and tables. Impersonal or collective "我们".
- **学术笔记风 (Academic Notes)** — formal, precise, theory-focused. Uses formulas and citations. Avoids colloquialisms.
- **实验记录风 (Experiment Log)** — process-oriented, fact-based. Records setup, method, results, and issues encountered.

Apply the chosen style consistently throughout the writing. For tool-related posts (prefix `Tool_`), suggest 个人随笔风 as the default since that's what existing Tool posts use.

### Step 1: Analyze the File

Read the file and assess what needs fixing. Check these areas:

### Step 2: Fix the Filename

Read `references/naming-conventions.md`. The file must follow the pattern `Prefix_Description.md` (e.g., `Note_learn_rl.md`). The prefix must match the level-1 tag in front matter.

- If the filename is wrong, propose the corrected name to the user.
- Rename with `git mv` to preserve history (if the file is already tracked).

### Step 3: Fix Front Matter

Read `references/front-matter-guide.md`. Check for:

- **Missing `title`** — extract from the first heading in the content, or ask the user.
- **Missing `date`** — use the current date/time in `YYYY-MM-DD HH:mm:ss` format (Asia/Shanghai timezone).
- **Missing `tags`** — ask the user. Guide them with `references/tag-conventions.md`. The filename prefix must match the level-1 tag.
- **Missing `author`** — set to `kzzzza`.
- **Missing `index_img` / `banner_img`** — leave empty or set to `/img/wallpaper01.png`. Ask the user if they want a custom image.
- **Format inconsistencies** — date format, YAML syntax issues. Fix these directly but mention them in the diff.

### Step 4: Check Images

Read `references/image-guide.md`. Scan the post body for image references:

- If the post references local image files, verify they exist at the referenced path.
- If images need to be moved into `source/img/image_blog/<topic>/`, propose the move.
- Check alt text is present (it becomes the visible caption).
- Flag any broken or missing image paths.

### Step 5: Review and Apply

Show a clear diff (or summary of changes) and ask the user to confirm. After applying:

1. Run `npx hexo server` (use `run_in_background` so you're notified when it's ready).
2. Tell the user the dev server is running at `http://localhost:4000` and ask them to review the post in their browser.
3. **Wait for the user** to open the preview, check everything, and explicitly confirm the post looks correct.
4. **After user confirmation**, shut down the hexo server by killing the process on port 4000:
   ```bash
   kill $(lsof -t -i :4000)
   ```
5. Only after the server is shut down, mark the task complete and end the conversation.

---

## Workflow 2: Chinese-to-English Translation

When the user wants to translate a Chinese post into English with bilingual display:

### Step 1: Read the Post

Read the post file. Confirm it has substantial Chinese content. If the post already has a `data-lang="en"` block, ask whether to replace it or keep both.

### Step 2: Understand the Bilingual Format

Read `references/bilingual-format.md`. The blog uses a custom system with `<div class="lang-content" data-lang="zh/en">` blocks. Note the blank line requirements — they are non-negotiable for the Markdown renderer to work.

### Step 3: Choose Translation Style

Ask the user which English style they prefer (use AskUserQuestion):

- **Academic/Formal** — precise, scholarly tone suitable for research notes and technical papers.
- **Conversational/Blog-style** — natural, approachable tone that reads like a native English blog.
- **Technical/Literal** — close to the original Chinese structure, preserving technical precision even if slightly less idiomatic.

### Step 4: Translate

Translate the Chinese content into English, preserving:

- All Markdown formatting (headings, lists, links, code blocks, blockquotes)
- Image references (paths kept exactly as-is)
- Technical terms and proper nouns (keep consistent translations throughout)
- Math expressions (MathJax `$$` and `$` blocks — do not translate inside them)
- Custom HTML tags like `<font style="...">` and Hexo tags like `{% note success %}`

### Step 5: Build the Bilingual Structure

Wrap the content like this (note the blank lines):

```markdown
<div class="lang-content" data-lang="zh">

[Original Chinese content — DO NOT MODIFY A SINGLE CHARACTER]

</div>

<div class="lang-content" data-lang="en">

[Your English translation]

</div>
```

The Chinese block must be the user's original content verbatim. The English block goes second. Both blocks share the same heading structure so the TOC filter works correctly.

### Step 6: Review and Apply

Show a diff and ask the user to confirm. After applying:

1. Run `npx hexo server` (use `run_in_background` so you're notified when it's ready).
2. Tell the user the dev server is running at `http://localhost:4000`. Ask them to check: the language toggle button (bottom-right), TOC filtering, and that both languages render correctly.
3. **Wait for the user** to open the preview and explicitly confirm everything looks right.
4. **After user confirmation**, shut down the hexo server:
   ```bash
   kill $(lsof -t -i :4000)
   ```
5. Only after the server is shut down, mark complete and end the conversation.

---

## Reference Files

Read these as needed — not all at once:

| File | When to read |
|------|-------------|
| `references/chinese-style-guide.md` | Format workflow: choosing Chinese writing style |
| `references/naming-conventions.md` | Format workflow: fixing filenames |
| `references/front-matter-guide.md` | Format workflow: fixing front matter |
| `references/tag-conventions.md` | Format workflow: choosing tags |
| `references/image-guide.md` | Format workflow: checking images |
| `references/bilingual-format.md` | Translation workflow: understanding the div structure |

## Quick Reference: Commands

Use `npx hexo <command>` (or `npm run <script>` if npx fails):

```bash
npx hexo server          # Start dev server on port 4000 (or: npm run server)
npx hexo new "Title"     # Create a new post from scaffold
npx hexo generate        # Build static files (or: npm run build)
npx hexo clean           # Clear cache (or: npm run clean)
```

When starting the dev server, use `run_in_background` so you're notified when it's ready. The server runs at `http://localhost:4000`.

**Important**: Always shut down the server before ending the conversation:
```bash
kill $(lsof -t -i :4000)
```
