# Kz Journal

一套与 [Blog of Kz](https://kzzzza.github.io) 共用视觉风格的本地 Obsidian 主题。
参考博客的 `_tokens.styl`、`_base.styl` 和 `_post.styl`，使用黑白底色、琥珀色点缀和细分隔线。

正文使用博客相同的宋体字体序列；标题、代码和界面使用等宽字体序列。无需联网加载字体，缺少首选字体时使用系统字体。
主题适配实时预览、阅读模式、属性、代码、表格、引用、任务、原生导航、菜单、设置，以及现有 Kz Native Home 面板。
主题只提供样式；日记模板、日历图标、Tasks 日期规则和主页布局由现有配置管理。

## 修改和安装

编辑 `Kz Journal/theme.css`。文件开头是明暗模式颜色，第二部分是 Obsidian 变量，后面是组件排版。
正文宽度为 `43.2em`，行高为 `1.8`，与博客设置对应。浅色模式中的文字强调色使用较深的 `#9c6500`，深色为博客的 `#ffb000`。
`manifest.json` 是 Obsidian 标准主题清单，可以将整个 `Kz Journal` 目录复制到其他库的 `.obsidian/themes/` 中。

更新主题文件，不修改当前库的设置：

```sh
python3 tools/obsidian-theme/install.py --vault /你的/笔记库
```

首次安装也统一字体、主题选择、阅读宽度并关闭半透明时，先关闭目标笔记库，再运行：

```sh
python3 tools/obsidian-theme/install.py --vault /你的/笔记库 --apply-style
```

每次安装都会在目标库的 `.obsidian/theme-backups/` 下备份原有外观设置、编辑器设置，以及已有的 Kz Journal 主题文件。
`--apply-style` 仅停用四个有冲突的旧 CSS 片段：`hx-color`、`note-width`、`highlight-txt`、`theme-dark-img`，文件本身保留。
原有面板顶栏隐藏片段、导出样式和日历标记保留。已有文字内容、插件设置和工作区布局不修改。

## 在 Obsidian 中使用

在“设置 → 外观 → 主题”中选择 **Kz Journal**。基础配色仍跟随系统，也可以在 Obsidian 中手动切换明暗。
“可读行宽”控制文章栏宽；关闭后仍可使用全宽写作。
如果要更改字体，仍可在 Obsidian 的字体设置中覆盖主题默认值。

退出主题时直接选择“默认”或其他主题。如果需要完全恢复安装前的字体和 CSS 片段，关闭笔记库后，将对应备份中的 `appearance.json` 和 `app.json` 复制回 `.obsidian/`。

本主题保存在博客仓库的 `tools/` 下，不参与 Hexo 页面生成。笔记库中的安装副本位于 `.obsidian/` 内。

安装脚本的设置保留检查：`python3 tools/obsidian-theme/test_install.py`。
