# Blog of Kz

Hexo 8 + 自制 `kz` 主题，推到 `master` 自动部署到 <https://kzzzza.github.io>。

这份文档是**日常更新的操作手册**。主题内部怎么实现的看 `CLAUDE.md`，这里只讲「我要做 X，敲什么」。

```bash
npm install          # 首次
npm run server       # http://localhost:4000，改文件自动刷新
```

端口被占了就 `npx hexo server -p 4001`。`npm run server` 会先跑一遍缩略图再起服务；只想起服务用 `npx hexo server`。

---

## 目录

- [写一篇笔记](#写一篇笔记)
- [写一篇随想](#写一篇随想)
- [翻译](#翻译)
- [图片](#图片)
- [导航与友链](#导航与友链)
- [相册](#相册)
- [发布](#发布)
- [速查](#速查)

---

## 写一篇笔记

```bash
npx hexo new post "文章标题"        # → source/_posts/文章标题.md
```

模板里已经带好字段说明，写完删掉那段注释即可。

```yaml
---
title: uv入门使用记录
date: 2026-05-27 16:00:00
kind: toolchain          # 体裁，填一个
tags: [Python]           # 领域，可多个，也可以留空
---
```

### 两条轴，不共用词表

| | 回答 | 取值 |
|---|---|---|
| `kind` | 我**为什么**写这篇 | `project` `paper` `bug` `toolchain` `guide` |
| `tags` | 这篇**讲什么** | `RL` `Robotics` `OS` `Web` `Agent` `Python` …开放 |

- `kind` 只能填一个，填错或不填会退回 `其他`。
- `tags` 别写体裁词。`Note`/`Summary`/`Tool` 这类以前混在标签里的词已经清掉了，不要写回去。
- 工具链类文章常常没有值得写的领域，**留空是正常的**，靠 `kind` 分类就够。
- 新领域直接写，`/tags/<名字>/` 页面和左栏计数会自动出现。经验法则：**一个标签少于 2 篇就不值得存在**，那是标题的复述。

### 可选字段

```yaml
hide: true       # 全站隐藏，permalink 仍然可访问
archive: true    # 只在 /notes/ 隐藏
sticky: 100      # 数字越大越靠前（只影响首页，不影响 /notes/ 的时间排序）
```

### 文件名

文件名**只是排序键**，不参与分类，改名不会改分类——但**会改 URL**（permalink 是 `:year/:month/:day/:title/`，`:title` 取完整文件名）。已经发出去的文章别改名。

### 草稿

```bash
npx hexo new draft "标题"        # → source/_drafts/，不参与构建
npx hexo publish 标题            # 移进 source/_posts/（文件名，不带 .md）
```

想在本地看草稿，把 `_config.yml` 的 `render_drafts` 临时改成 `true`（第 42 行）。**没有 `--draft` 命令行参数**，别记错了。改完记得改回 `false`，否则草稿会跟着上线。

---

## 写一篇随想

技术之外的东西——生活总结、读书笔记、随手记的想法。

```bash
npx hexo new thought "标题"
```

```yaml
---
title: 九月的一些零碎
date: 2026-09-02 21:30:00
section: thoughts        # 唯一必需的区别
---
```

`section: thoughts` 把它归到 `/thoughts/`：按年月分组的日记版式，日期在左，开头段落常驻，没有筛选也没有折叠。

**随想不参与任何标签体系。** 写了 `tags:` 也会被完全忽略——不会生成 `/tags/` 页面，不会出现在 `/notes/` 左栏，不会计入领域计数。不用刻意不写，写了也没事。

不写 `section` 的文章默认是笔记。

---

## 翻译

站点是双语的，`/en/` 下是完整镜像。中文是原文，英文由 DeepSeek 生成后提交进 `i18n/en/`。**构建过程不联网、不需要密钥**，翻译是你手动跑的一步。

### 首次配置

```bash
cp .env.example .env
$EDITOR .env                     # 填 DEEPSEEK_API_KEY
```

`.env` 是 gitignored 的。**密钥永远不要写进任何被 git 跟踪的文件**，`.env.example` 是模板，里面必须是空值。

### 日常

```bash
npm run translate:status         # 谁翻了、谁过期了、谁被冻结了
npm run translate:dry            # 出计划和费用估算，不调 API
npm run translate                # 翻译有变动的部分
```

**是增量的。** 没改过的文章按 `source_hash` 跳过；改过的文章里，只有实际变动的段落会重新翻译，其余走缓存（`.cache/translate/`）。改一个错别字不会重翻整篇。

### 常用参数

```bash
npm run translate -- --only rl        # 文件名包含 rl 的
npm run translate -- --only pages/    # 只翻独立页面
npm run translate -- --force          # 忽略缓存和 hash，全部重翻
```

> npm 传参数要加 `--`，否则参数会被 npm 自己吃掉。

### 手改译文

觉得机翻不对，直接改 `i18n/en/<文件名>.md`，然后在它的 front matter 里加：

```yaml
reviewed: true
```

**这一篇从此冻结**，以后 `npm run translate` 不会再覆盖它。之后中文原文若有改动，`translate:status` 会把它列为「已冻结但原文已变」提醒你。

### 改了 tags 或 kind 要重翻吗

**不用。** `source_hash` 只哈希标题和正文，front matter 的其他字段不参与。改分类是零成本的。

### 测试翻译管线

```bash
npm run translate:check          # 不需要密钥，测占位符保护逻辑
```

改过 `tools/lib/` 之后跑一下。公式、代码块、Hexo 标签、URL 在送去翻译前会被替换成占位符，回来时逐个校验——少一个就直接报错，不会静默地把公式翻烂。

---

## 图片

三件不同的事，别混：

| | 干什么 | 什么时候 | 提交吗 |
|---|---|---|---|
| `npm run thumbs` | 生成相册缩略图 | 每次 `npm run build` 自动跑 | **不提交**（gitignored） |
| `npm run images` | 压缩已提交的原图 | 加了新照片之后，手动 | 是（改的是原文件） |
| 手动 | 文章里的插图 | 随时 | 是 |

### 文章插图

丢进 `source/img/`，正文里写 `![说明](/img/xxx.png)`。

**先压再提交。** 图片一旦进了 git，历史里就永远有它——之后再压缩只会让仓库更大（新增一个 blob，旧的不会消失）。截图用 PNG，照片用 JPEG。

### 相册照片

放进 `source/img/gallery/`，然后跑：

```bash
npm run images                   # 只报告，什么都不写
npm run images -- --write        # 真的改文件
```

把长边压到 2560px、质量 88 重新编码。**这是有损且不可逆的**——写完之后原图只存在于 git 历史里。所以先不带 `--write` 跑一遍读表，确认无误再写。

只在能省下足够多字节时才动一个文件（省不到 10 KB 的跳过）。原因是 git 存重写后的文件是一个全新 blob，二进制没法做增量压缩——拿 1 KB 磁盘换 600 KB 永久历史是纯亏。

格式不会被转换。PNG 壁纸转 JPEG 能省更多，但文件名是引用（`gallery.yml` 和文章里都写着 `/img/wallpaper05.png`），改名是内容变更不是图片优化，不该由脚本代劳。

### 缩略图

`npm run build` 会自动跑，产物在 `source/img/thumb/`，**gitignored，永远不要提交**——把图片字节挡在 git 之外正是它存在的意义。

```bash
npm run thumbs:check             # 只检查是否过期，不写
npm run thumbs -- --force        # 忽略缓存重新生成
```

没装 `sharp` 或者清单缺失时会自动降级成加载原图。慢，但不会坏。

---

## 导航与友链

`/links/` 页，两栏。全部数据在 `_config.kz.yml` 末尾的 `friends:` 里。

```yaml
friends:
  - title: LoveApple14434
    intro: 一条爱苹果的水煮鱼
    intro_en: A poached fish that loves Apple
    link: https://loveapple.space
    avatar: https://loveapple.space/img/machinist.jpg
    group: blog

  - title: 菜鸟教程
    title_en: runoob
    intro: 各种语言的基础教程与在线实例
    intro_en: Beginner tutorials for a lot of languages, with runnable examples
    link: https://www.runoob.com
    group: site
```

| 字段 | 说明 |
|---|---|
| `title` | 名字，必填 |
| `link` | 地址，必填 |
| `intro` | 一句话，可省 |
| `avatar` | 头像图片地址，可省。会直连对方站点；挂了就自动隐藏，不会留碎图标 |
| `group` | `blog` = 朋友的博客 / `site` = 推荐的站点。缺省 `blog` |

### 英文版

`title` `intro` `link` 三个字段都可以加 `_en` 后缀，英文页会用那一份：

```yaml
link: https://hexo.io/zh-cn/
link_en: https://hexo.io/
```

**不写就回落到中文那份**，所以只翻一半也不会漏行。配置里的字符串不走 `npm run translate`（那个只读 markdown 和 gallery 的 YAML），所以要英文就得手写。

### 空栏不会画空框

某一组一条都没有时不渲染那一栏，页面是一列铺满，不会留一个洞。

---

## 相册

内容在 `source/_data/gallery.yml`：

```yaml
albums:
  - name: Reflections in NJU
    cover: /img/gallery/wallpaper001.jpg
    description: 关于我在NJU的四年
    photos:
      - src: /img/gallery/ds1.jpg
        caption: 电子设计竞赛护身符
        watermark: true
```

这是**内容**不是配置，所以走翻译管线——`npm run translate` 会生成 `i18n/en/data/gallery.yml`。

加照片的完整流程：

```bash
cp ~/新照片.jpg source/img/gallery/
npm run images -- --write        # 压到 2560px
$EDITOR source/_data/gallery.yml # 写 caption
npm run translate                # 翻译 caption
npm run server                   # 看一眼
```

---

## 发布

```bash
git add -A
git commit -m "..."
git push origin master
```

推上去就触发 `.github/workflows/pages.yml`：`npm ci` + `npm run build`，产物部署到 GitHub Pages。通常一两分钟。**不要手动跑 `hexo deploy`。**

### 推之前

```bash
npm run build                    # 构建有没有报错
npm run css:check                # 样式两条不变量
npm run translate:status         # 有没有漏翻的
```

`translate:status` 报「need work」就跑一次 `npm run translate`。漏翻不会让构建失败——那一页会用中文原文镜像到 `/en/`，链接不断，只是没翻。

`public/` 是 gitignored 的，本地构建产物不进仓库。

---

## 速查

```bash
# 写
npx hexo new post "标题"          # 笔记
npx hexo new thought "标题"       # 随想
npx hexo new draft "标题"         # 草稿
npm run server                   # 本地预览

# 翻
npm run translate:status
npm run translate
npm run translate:check          # 不用密钥

# 图
npm run images                   # 看看要压哪些
npm run images -- --write        # 真压（不可逆）
npm run thumbs:check

# 查
npm run build
npm run css:check
npm run clean                    # 缓存乱了的时候
```

### 目录

```
source/_posts/     文章（笔记和随想都在这，靠 section 区分）
source/_drafts/    草稿
source/img/        图片；gallery/ 是相册，thumb/ 是生成的
source/_data/      gallery.yml
source/about/      关于页
i18n/en/           英文译文，提交进仓库
_config.yml        Hexo 本体
_config.kz.yml     主题配置（导航、友链、i18n、终端…）
themes/kz/         主题本体，改这里之前先看 CLAUDE.md
tools/             翻译、缩略图、压图、自检
.env               密钥，gitignored
```

### 几条不要做的事

- 不要把密钥写进被跟踪的文件，`.env.example` 里必须是空值
- 不要提交 `source/img/thumb/` 和 `public/`
- 不要直接改 `themes/kz/_config.yml`，配置都在 `_config.kz.yml`
- 不要给已发布的文章改文件名（会换 URL）
- 不要在 `tags` 里写体裁词（`Note` `Tool` `Summary` 之类）
- 不带 `--write` 先跑一次 `npm run images`，那个操作不可逆

### 站内终端

`Ctrl+K` 然后 `Z` 打开一个模拟 shell，文件树跟着站点的分类走：

```
ls /notes/paper          # 和 /notes/ 左栏「论文」是同一批
ls /thoughts
grep 关键词 /notes
help
```
