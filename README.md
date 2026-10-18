# Blog of Kz

Hexo 8 + 自制 `kz` 主题。推到 `master` 自动部署到 <https://kzzzza.github.io>。

这份文档只有工作流和命令。实现细节看 `CLAUDE.md` 和 `themes/kz/README.md`。

```bash
npm install          # 只需一次
```

- 本地预览一律 <http://localhost:4000>，端口被占用就 `npx hexo server -p 4001`
- 改完 `source/_data/*.yml` 或 `themes/kz/source/css/_*.styl`，**必须先 `npm run clean`**，否则改动不生效
- 推送前三件事：`npm run build` / `npm run css:check` / `npm run translate:status`

---

## 目录

- [1. 写一篇笔记](#1-写一篇笔记)
- [2. 写一篇随想](#2-写一篇随想)
- [3. 给已有相册加照片](#3-给已有相册加照片)
- [4. 新建一个相册](#4-新建一个相册)
- [其他常用操作](#其他常用操作)
- [命令速查](#命令速查)

---

## 1. 写一篇笔记

### 1.1 创建

```bash
npx hexo new post "uv入门使用记录"
# → source/_posts/uv入门使用记录.md
```

### 1.2 填 front matter

```yaml
---
title: uv入门使用记录
date: 2026-05-27 16:00:00
kind: toolchain          # 体裁，填一个
tags: [Python]           # 领域，可多个，可留空
---
```

`kind` 取值（只能填一个）：

| 值 | 含义 |
|---|---|
| `project` | 项目 |
| `paper` | 论文 |
| `bug` | 排错 |
| `toolchain` | 工具链 |
| `guide` | 指南 |

`tags` 取值开放：`RL` `Robotics` `OS` `Web` `Agent` `Python` …不要写体裁词。

可选字段：

```yaml
hide: true       # 全站隐藏，permalink 仍可访问
archive: true    # 只在 /notes/ 隐藏
sticky: 100      # 数字越大越靠前
translate: false # 只保留中文版本，跳过英文翻译和发布
```

写完删掉模板里那段注释。

### 1.3 写正文

```bash
$EDITOR source/_posts/uv入门使用记录.md
```

插图：图片放 `source/img/`，正文写 `![说明](/img/xxx.png)`。截图用 PNG，照片用 JPEG，**先压再提交**。

### 1.4 本地预览

```bash
npm run server
# 打开 http://localhost:4000/notes/
```

改 markdown 会自动刷新，不用重启。

### 1.5 翻译

```bash
npm run translate:status         # 看谁需要翻
npm run translate                # 翻有变动的部分
```

首次需要配置密钥：

```bash
cp .env.example .env
$EDITOR .env                     # 填 DEEPSEEK_API_KEY
```

#### 单篇文章只保留中文

某篇文章只想保留中文时，在文章顶部两个 `---` 之间加上 `translate: false`（布尔值，不加引号）：

```yaml
---
title: 只保留中文的文章
date: 2026-10-17 12:00:00
translate: false
---
```

这个字段写在 `source/_posts/` 下的中文原文中，笔记和随想都适用。不写时维持默认翻译行为。

设为 `false` 后，翻译脚本会跳过该文章，`--force` 和 `--force-reviewed` 也不会覆盖这个设置。即使已有 `i18n/en/` 译文，构建时也会移除该文章的英文页面、英文列表条目和英文 RSS 条目，中文文章不再显示语言切换入口，中文正文和列表展示保持原有设置。

改完运行：

```bash
npm run translate:status         # 该文章应显示 (translate: false)
npm run build                    # 更新页面，无需调用翻译 API
```

部署后线上生效。已有译文文件会保留；删除这个字段或改成 `translate: true` 后，重新构建即可恢复发布已有译文。如果还没有译文，或中文内容已经更新，先运行 `npm run translate`。

`reviewed: true` 写在英文译文中，用来保留人工校对结果；`translate: false` 写在中文原文中，用来关闭该文章的英文翻译和发布。

### 1.6 检查并部署

```bash
npm run build
npm run css:check
npm run translate:status

git add -A
git commit -m "note: uv入门使用记录"
git push origin master
```

推上去后一两分钟自动上线。

---

## 2. 写一篇随想

### 2.1 创建

```bash
npx hexo new thought "九月的一些零碎"
# → source/_posts/九月的一些零碎.md
```

### 2.2 填 front matter

```yaml
---
title: 九月的一些零碎
date: 2026-09-02 21:30:00
section: thoughts        # 唯一必需的字段，模板已带
---
```

不用写 `tags`，写了也会被忽略。

### 2.3 写正文

```bash
$EDITOR source/_posts/九月的一些零碎.md
```

段落之间**空一行**，否则会挤成一整块没有段距。

引用古诗文用 `{% verse %}`：

```
{% verse @李白《將進酒》 %}
君不見黃河之水天上來，奔流到海不復回。
君不見高堂明鏡悲白髮，朝如青絲暮成雪。
{% endverse %}
```

引用整段散文（词话、序、注）加 `prose`：

```
{% verse prose @王國維《人間詞話》 %}
古今之成大事業、大學問者，必經過三種之境界……
{% endverse %}
```

引用歌词用 `lyrics` 模式横排显示，空行用于分节，`@` 后可选填作者和歌名：

```text
{% verse lyrics @作者《歌名》 %}
第一行歌词
第二行歌词

下一节歌词
{% endverse %}
```

规则：

- 一行一句，照抄原文。繁体简体都行，但**不会自动转换**，写什么就是什么
- 块内不会被翻译成英文
- 韵文模式单行超过 32 字会**构建失败**，改用 `prose`
- `lyrics` 模式保留换行和空行，长句在窄屏自动折行，不受 32 字限制

`verse` 和 `prose` 模式竖排，`lyrics` 模式横排，共用 `font.verse` 字体配置和同一份字体子集（当前为马善政楷书）。字体是按**用到的字**裁出来的子集，
所以**写了新的 verse 块就要重跑一次**，否则新字会悄悄退回站点衬线体：

```bash
npm run versefont                # 重建 source/fonts/verse.woff2
npm run versefont:check          # 检查有没有字漏在子集外
npm run verse:check              # 检查横竖排渲染、歌词分节和字体扫描
```

`versefont` 需要 `uv`（`brew install uv`），`versefont:check` 不需要。
改完记得把 `source/fonts/` 一起提交。

### 2.4 本地预览

```bash
npm run server
# 打开 http://localhost:4000/thoughts/
```

### 2.5 翻译

```bash
npm run translate:status
npm run translate
```

随想只保留中文时，在中文原文的 front matter 加上 `translate: false`，用法见[单篇文章只保留中文](#单篇文章只保留中文)。

### 2.6 检查并部署

```bash
npm run versefont:check          # 只有写了 verse 块才需要
npm run build
npm run css:check
npm run translate:status

git add -A
git commit -m "thought: 九月的一些零碎"
git push origin master
```

---

## 3. 给已有相册加照片

### 3.1 放文件

```bash
cp ~/新照片.jpg source/img/gallery/
```

### 3.2 压缩原图

```bash
npm run images                   # 先看要压哪些，只报告不写
npm run images -- --write        # 真的改文件
```

`--write` 会压掉 `source/img/` 下**所有**长边超 2560px 的图，不只你刚加的那张，且不可逆。先跑上面那条读表。

### 3.3 写进 gallery.yml

```bash
$EDITOR source/_data/gallery.yml
```

在目标相册的 `photos:` 下追加：

```yaml
      - src: /img/gallery/新照片.jpg
        caption: 照片说明
        watermark: true
```

### 3.4 翻译 caption

```bash
npm run translate                # 生成 i18n/en/data/gallery.yml
```

### 3.5 本地预览

```bash
npm run clean                    # 必须，否则页面还是旧的
npm run server
# 打开 http://localhost:4000/gallery/
```

server 已经在跑的话先回那个终端 `Ctrl+C`，再执行上面两条。

### 3.6 检查并部署

```bash
npm run build
npm run css:check
npm run translate:status

git add -A
git commit -m "gallery: 新照片"
git push origin master
```

**不要提交 `source/img/thumb/`**（已 gitignored，缩略图每次构建自动生成）。

---

## 4. 新建一个相册

### 4.1 放文件

```bash
cp ~/照片1.jpg ~/照片2.jpg source/img/gallery/
```

### 4.2 压缩原图

```bash
npm run images
npm run images -- --write
```

### 4.3 写进 gallery.yml

```bash
$EDITOR source/_data/gallery.yml
```

在 `albums:` 下追加一整块：

```yaml
  - name: Inspiration
    cover: /img/gallery/照片1.jpg
    description: 一些有意思事情的自留
    photos:
      - src: /img/gallery/照片1.jpg
        caption: 说明一
        watermark: true
      - src: /img/gallery/照片2.jpg
        caption: 说明二
        watermark: true
```

| 字段 | 说明 |
|---|---|
| `name` | 相册名，必填 |
| `cover` | 封面图路径，必填 |
| `description` | 一句话，可省 |
| `photos[].src` | 图片路径，必填 |
| `photos[].caption` | 图片说明，可省 |
| `photos[].watermark` | `true` 加水印，可省 |

### 4.4 翻译

```bash
npm run translate
```

### 4.5 本地预览

```bash
npm run clean                    # 必须
npm run server
# 打开 http://localhost:4000/gallery/ 和 /en/gallery/
```

### 4.6 检查并部署

```bash
npm run build
npm run css:check
npm run translate:status

git add -A
git commit -m "gallery: Inspiration"
git push origin master
```

---

## 其他常用操作

### 草稿

```bash
npx hexo new draft "标题"        # → source/_drafts/，不参与构建
npx hexo publish 标题            # 移进 source/_posts/（不带 .md）
```

本地看草稿：把 `_config.yml` 第 42 行 `render_drafts` 改成 `true`，看完改回 `false`。

### 加友链 / 导航站点

```bash
$EDITOR _config.kz.yml           # 末尾 friends:
```

```yaml
  - title: 菜鸟教程
    title_en: runoob               # 可省，英文页用
    intro: 各种语言的基础教程与在线实例
    intro_en: Beginner tutorials for a lot of languages
    link: https://www.runoob.com
    link_en: https://hexo.io/      # 可省，英文页用
    group: learn
```

`group` 取值：`blog`（朋友的博客）/ `learn`（学习）/ `tool`（工具）/ `find`（找东西）。

加新分类：在 `_config.kz.yml` 的 `link_groups:` 加 slug，再到
`themes/kz/languages/zh-CN.yml` 和 `en.yml` 的 `links:` 下加同名标签。

配置里的字符串不走 `npm run translate`，英文要手写。

### 手改机翻译文

```bash
$EDITOR i18n/en/<文件名>.md
```

改完在它的 front matter 加一行，之后不会再被覆盖：

```yaml
reviewed: true
```

### 改样式

```bash
$EDITOR themes/kz/source/css/_post.styl
npm run clean                    # 必须，改 _*.styl 不 clean 不生效
npm run build
npm run css:check
```

### verse 字体

横排的 `{% verse lyrics %}` 和竖排的 `{% verse %}`、`{% verse prose %}` 共用这套流程。更换字体后，三个模式会一起生效。

写了新的 `{% verse %}` 块之后，**必须重跑一次子集**，否则新出现的字会悄悄退回
站点衬线体（页面不报错，一首词里混几个别的字体）：

```bash
npm run versefont                # 重扫所有 verse 块，重建子集字体
npm run versefont:check          # 有字漏在外面就失败，退出码 1
git add source/fonts && git commit -m "verse: 字体子集" && git push origin master
```

`versefont` 需要 `uv`（`brew install uv`），`versefont:check` 什么都不需要，
所以推送前跑 check 就够了。

**换一款字体**，改 `tools/versefont.mjs` 顶部的 `FONT` 块，这是全仓库唯一写死
字体的地方（CSS 里的 family 名 `Kz Verse` 固定不变，样式不用动）：

```bash
$EDITOR tools/versefont.mjs      # 换 FONT = { ... }
npm run versefont                # 重新下载、裁子集、换 OFL.txt 和清单
npm run server                   # 看一眼
```

现用 `mashanzheng` 马善政楷书。也可选脚本中预留的 `zhimangxing` 志莽行书、
`longcang` 龙藏。子集大小随引用文字变化，用别的字体就把 `url` 换成任何 curl 得到的 ttf 直链，
但**必须确认许可证允许网络嵌入** —— 方正行楷这类商用字体不行。

完整字体不进仓库（按需下到 gitignore 的 `.cache/`），只有子集 woff2、`OFL.txt`
和清单进 git。

### RSS

feed 是构建产物，写文章的流程不用做任何事。地址是：

```
https://kzzzza.github.io/atom.xml       # 中文
https://kzzzza.github.io/en/atom.xml    # 英文
```

主页第三个图标就指向当前语言的那一份，页面 `<head>` 里也有 autodiscovery ——
读者把主页地址丢进阅读器就能自动找到，不用手输 xml 地址。每份收最新 20 篇，
条目是摘要不是全文，带 `hide: true` 的文章不进 feed。

### 站内终端

`Ctrl+K` 然后 `Z` 打开。

```
ls /notes/paper
ls /thoughts
grep 关键词 /notes
mine              # 扫雷，-h 看用法
help
```

---

## 命令速查

```bash
# 写
npx hexo new post "标题"          # 笔记
npx hexo new thought "标题"       # 随想
npx hexo new draft "标题"         # 草稿
npx hexo publish 标题             # 草稿转正式

# 预览
npm run server                    # localhost:4000
npx hexo server -p 4001           # 换端口

# 翻译
npm run translate:status          # 谁需要翻
npm run translate                 # 翻有变动的
npm run translate:dry             # 出计划和费用，不调 API
npm run translate -- --only rl    # 只翻文件名含 rl 的
npm run translate -- --force      # 全部重翻
npm run translate:check           # 检查翻译保护和文章开关，不需要密钥

# verse 字体（写了 {% verse %} 才用得上）
npm run versefont                 # 重建子集字体，需要 uv
npm run versefont:check           # 有没有字漏在子集外
npm run verse:check               # 横竖排渲染、歌词分节和字体扫描

# 图
npm run images                    # 看要压哪些，不写
npm run images -- --write         # 真压，不可逆
npm run thumbs:check              # 缩略图是否过期

# 检查
npm run build
npm run css:check
npm run clean                     # 改完 _data/*.yml 或 _*.styl 必须跑

# 部署
git add -A
git commit -m "..."
git push origin master
```

### 不要做的事

- 不要把密钥写进被 git 跟踪的文件，`.env.example` 里必须留空
- 不要提交 `source/img/thumb/` 和 `public/`
- 不要直接改 `themes/kz/_config.yml`，配置都写在 `_config.kz.yml`
- 不要给已发布的文章改文件名（URL 会变）
- 不要在 `tags` 里写体裁词
- 不要不带 `--write` 就跳过那次 `npm run images` 预览
- 不要手动跑 `hexo deploy`

### 目录

```
source/_posts/     文章（笔记和随想都在这，靠 section 区分）
source/_drafts/    草稿
source/img/        图片；gallery/ 是相册，thumb/ 是生成的
source/_data/      gallery.yml
source/fonts/      verse 用的子集字体，提交进仓库
source/about/      关于页
i18n/en/           英文译文，提交进仓库
public/           构建产物，不提交（含 atom.xml / en/atom.xml）
_config.yml        Hexo 本体
_config.kz.yml     主题配置（导航、友链、i18n、终端…）
themes/kz/         主题
tools/             构建与翻译脚本
```
