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

### 添加个人项目

首页和站内导航的「项目」指向 `/projects/`，英文目录在 `/en/projects/`。两个目录都按 `_config.kz.yml` 中 `projects` 的顺序展示。笔记中的 `kind: project` 只用于文章分类。

将独立网页和所需资源放在 `source/projects/<slug>/`，以 `index.html` 为入口。Hexo 会原样复制这个子目录。然后在 `projects` 下追加一项。

```yaml
  - title: Example
    url: /projects/example/
    cover: /projects/example/cover.webp
    intro: 项目简介。
    intro_en: A short project description.
```

`cover` 可省略。英文目录支持 `title_en`、`intro_en` 和 `url_en`，缺省时沿用中文目录的值。修改配置后重启 `npm run server` 预览。

G1 Odometry 2.0 使用同一份页面，英文入口带 `?lang=en`。回放按动作和场景读取 `data/` 中的压缩数据，预览时请通过本地服务器访问 `/projects/g1-odometry/`。

### 添加自制 HTML 工具

工具目录位于 `/tools/`，清单集中在 `_config.kz.yml` 的 `tools:` 下。每个工具在博客详情页中嵌入运行，支持跟随博客切换明亮和夜间主题。

1. 将 HTML 放入 `source/_widgets/tools/<slug>.html`。完整 HTML 页面会保留自己的布局和脚本。
2. 在 `_config.kz.yml` 的 `tools:` 下添加条目：

   ```yaml
   - slug: example
     title: Example
     intro: 工具的中文简介。
     intro_en: A short description of the tool.
     widget: tools/example
   ```

3. 新建 `source/tools/example/index.md`：

   ```yaml
   ---
   title: Example
   layout: tool
   tool: example
   ---
   ```

4. 运行 `npm run build`，在 `/tools/example/` 预览。英文目录与详情页会自动生成，名称和简介支持 `title_en`、`intro_en`。

HTML 位于独立 iframe 中，样式需要在文件内定义。主题桥接会将当前模式写入 iframe 根元素的 `data-mode`（`light` / `dark`）；RobotVis Studio 还会读取博客的颜色、字体变量并同步三维场景。动作文件只在本地浏览器中处理，Three.js 和 JSZip 从本站加载。

工具页面会通过 `?lang=zh-CN` / `?lang=en` 将博客语言传给 HTML，“独立打开”也保留当前语言。RobotVis Studio 的按钮、提示和运行状态已支持这两种语言；添加其他工具时，需要在 HTML 内实现相应的文案切换。

`/tools/studio/` 提供 RobotVis Studio，可裁剪、拼接动作片段，编辑关键帧，导出动作 NPZ 和工程 ZIP。界面与三维场景跟随博客明暗主题，内部文案支持中英文。工具目录仅保留这一统一编辑器，回放、位姿和关键帧编辑均在编辑器内完成。

Studio 的上方分为素材、三维预览和参数窗口，下方是通栏时间轴。拖动窗口间的分隔线可调整素材和参数的宽度、时间轴的高度；聚焦分隔线后也可用方向键调整，按住 Shift 可加大步长。布局会记在当前浏览器中，顶部“重置窗口布局”可恢复默认比例并显示提示。“全屏工作台”会展开编辑区域；宿主不支持原生全屏时使用网页内展开，适用于 Obsidian 等内嵌预览，再次点击按钮或按 Esc 可还原。

时间轴缩放范围会随动作总时长调整。“适应全部”可完整显示长动作和多个片段，并在窗口宽度变化时重新适配；手动缩放会围绕播放头保留当前位置。拖动动作片段的左右边缘也只会缩放时间轴视图，不会改动动作范围或关键帧，也不会跳转播放位置；需要裁剪时，在右侧“片段”面板修改起始帧和结束帧。

三维预览会在模型、首个动作或工程加载后，根据当前姿态和窗口比例居中取景。播放栏的“相机”可切换“跟随机器人”和“固定相机”，默认跟随；跟随模式会保留手动旋转、缩放和平移后的观察角度与距离，固定模式则保持相机在场景中的位置。“重置视角”可重新完整显示当前机器人。

相机右侧的“倍率”可调整预览播放速率，默认为 1×，最小 0.25×，以 0.25× 为步长，也可直接输入倍率。播放中可随时调整；非步长值会就近取整到 0.25× 的整数倍。倍率只影响预览，不改变动作数据、时间轴时长、输出 FPS 或导出文件。

片段衔接统一在“片段过渡”面板设置：可分别勾选对齐 XY 坐标和 yaw 朝向，再设置过渡时长、插值曲线及引导关键帧。工具先对齐下一片段，再从前一片段末帧插值到对齐后的下一片段首帧。时长为 0 时直接衔接；设为正数后，可以双击时间轴中的过渡区添加关键帧，在同一面板内编辑关键帧时间，并使用位姿编辑器调整 root 和关节。时间轴的“设置过渡”可创建或打开过渡区，也可拖动过渡区右边缘调整时长。改变时长会保留关键帧的相对位置，导出的 NPZ 包含生成的过渡动作，工程 ZIP 保存对齐选项、时长、曲线和关键帧。旧工程会保留原来的对齐或插值行为，原有片段关键帧仍用于编辑动作内部。

引导帧默认记录相对于插值姿态的调整量。裁剪上一段或调整对齐选项后，引导帧会随接缝移动。勾选“锁定世界坐标”可固定该姿态。旧工程的绝对引导帧首次打开时保持原姿态，之后跟随接缝。过渡时间改为 0 会停用并保留引导帧，删除过渡会同时移除其引导帧。面板按输出帧逐帧计算水平最大偏移、路径长度、峰速、关节跳变和超限帧数。

时间轴支持按时间、序列帧或源帧定位，帧号从 0 开始。菱形按钮可跨片段跳到前后关键帧。点击接缝标记再选“放大过渡”，可以单独查看过渡和前后各一秒。“循环预览”循环播放相同范围，选中普通片段时则循环整个片段。切回“适应全部”可返回全局视图。手机窄屏下可左右滑动时间轴工具栏，预览下方可切换素材和参数。

在三维预览的“辅助显示”里可以单独开关根节点、左右手和各个足端的轨迹。过去的轨迹用实线，未来用虚线，距离播放头越远越淡。轨迹有三种显示范围。

- **跟随播放头**默认逐帧显示前后各 2 秒，单侧范围可在 0.5～10 秒间调整。拖动播放头或播放时会复用相邻轨迹。
- **完整片段**保留转弯与折返，简化近似直线的部分。简化时按相同时刻比较空间位置，误差阈值为 5 毫米。
- **过渡及前后各 1 秒**显示距播放头最近的过渡，方便检查衔接。工程有计时过渡时可选。

默认按采样位置连线。勾选“平滑轨迹”后使用 Catmull-Rom 样条，平滑只影响预览。根节点相邻输出帧的位移同时超过 0.5 米和每秒 8 米对应的单帧距离时，轨迹会断开并标红。点击“位移跳变”可依次定位。断线是目视检查提示，不会修改工程或导出的数据。

“辅助显示”还提供前后 0.15 秒的姿态重影和足端接触估算。足端估算以足部外包框底面中心与地面 Z=0 的距离为依据。低于地面 1.5 厘米标为穿地，高于 3 厘米标为离地，连续近地且水平速度超过 0.15 米/秒时提示可能打滑。此结果仅用于目视检查，不包含接触力或动力学仿真。“关节曲线”显示当前片段或过渡的关节位置和速度，点击曲线可定位，双击位置曲线可设置关键帧。

裁剪范围外的关键帧会随工程保存。输出 FPS 控制采样，多个编辑落在同一输出帧时可在片段面板预览该帧。Delete 优先删除明确选中的关键帧。使用 Ctrl/⌘ Z 撤销，Ctrl/⌘ Shift Z 或 Ctrl Y 重做。编辑器最多保留 100 步历史。保存按钮上的圆点表示有改动尚未保存到 ZIP。

“草稿”使用本机浏览器的 IndexedDB 自动保存编辑和相关素材，可在同一浏览器中恢复或删除。切换博客语言时会保留当前工程、选区、撤销记录和预览倍率。浏览器清理网站数据会清除草稿，请另存工程 ZIP 作为备份。打开 ZIP 时会先校验模型、动作和关键帧，再替换工作区。缺少外部模型时，可选择匹配的目录或取消恢复。

导入模型目录时，编辑器解析 URDF、MJCF 和 HRDF 配置，过滤包说明等无关 XML。外部 G1 需通过关节名、连接关系、轴向、旋转和已知几何偏移校验。导出前可点击“导出字段”核对数组、四元数顺序、总帧数和 FPS。G1 WXYZ 仅刚体位姿保留 `fps`、`body_pos_w`、`body_quat_w`。位姿与速度版本额外写出 `joint_pos`、`joint_vel`、`body_lin_vel_w`、`body_ang_vel_w`。速度由编辑后的序列按输出 FPS 重新计算，端点用单侧差分，单帧速度为零。

Studio 的界面样式、轨迹、速度计算和草稿存储模块位于 `source/assets/studio/`。固定版本 Three.js、JSZip 及许可证放在 `source/assets/vendor/`，随博客发布，运行时从本站加载。

“工程打包模型”控制“保存工程 ZIP”中的 `model/` 目录。勾选后，内置 G1 会包含 `g1_29dof.robotvis.json` 模型描述、所有引用的 STL 网格及 Unitree BSD 许可证；导入的模型会包含配置文件、网格和纹理等依赖。恢复工程时优先使用 ZIP 内的模型文件。未打包模型的旧 G1 工程仍可使用页面的内置模型恢复。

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
source/projects/   项目目录与各项目的独立网页
i18n/en/           英文译文，提交进仓库
public/           构建产物，不提交（含 atom.xml / en/atom.xml）
_config.yml        Hexo 本体
_config.kz.yml     主题配置（导航、友链、i18n、终端…）
themes/kz/         主题
tools/             构建与翻译脚本
```
