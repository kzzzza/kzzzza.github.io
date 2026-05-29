---
title: uv入门使用记录
date: 2026-05-27 16:00:00
tags: [Tool, Python, Summary]
author: kzzzza
index_img: /img/wallpaper05.png
banner_img: /img/wallpaper05.png 
---

<!-- more -->

<div class="lang-content" data-lang="zh">

## 为什么会开始用uv

最近参与的一些开源项目开始用 uv 作为包管理器，`pyproject.toml` 旁边都有一个 `uv.lock`。之前一直是用 conda 管理 Python 环境的，~~不得不说 conda 在装一些非 Python 的二进制依赖（比如 cudatoolkit）时确实好用~~，但每次 `conda install` 都要等依赖解析等到怀疑人生，而且一个环境动不动就几个 G，还会有一些奇怪的版本冲突问题。

于是花了一个下午翻了翻 uv 的文档，把它常用的工作流捋了一遍，记录在这里。后面也会和 conda 做个对比，方便之后决定什么场景用什么工具。

{% note info %}
本文基于 uv 的官方文档 [uv docs](https://docs.astral.sh/uv/) 和 conda 的官方文档 [conda docs](https://docs.conda.io/projects/conda/en/stable/user-guide/getting-started.html) 整理，写这篇文章时的 uv 版本是 0.8.x。部分内容参考了 Astral 团队发布的介绍博客 [uv: The Next-Generation Python Package Manager](https://astral.sh/blog/uv)。
{% endnote %}

## uv是什么

uv 是 Astral 团队（也是 [ruff](https://github.com/astral-sh/ruff) 的开发者）用 Rust 写的 Python 环境和包管理器。核心卖点就一个：**快**。依赖解析和下载都比 pip 快一个数量级。

它的目标是统一 Python 工具链里的各种工具——pip、venv、pyenv、pipx、poetry 等等——全部合并到一个二进制文件里。按照[官方文档](https://docs.astral.sh/uv/)的说法，uv 既可以作为单个工具替换 pip 的工作流（`uv pip install`），也可以作为完整的项目管理工具（`uv init` + `uv add` + `uv sync`）来用。

## 安装

一行命令（macOS / Linux）：

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Windows：

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

也可以用包管理器：

```bash
brew install uv      # macOS
scoop install uv     # Windows
```

具体的安装方式可以参考官方安装文档 [Installing uv](https://docs.astral.sh/uv/getting-started/installation/)。

装完之后：

```bash
uv --version
```

只有一个二进制文件，不到 30MB，不依赖任何 Python 运行时。

## 常用工作流

uv 的[项目概念](https://docs.astral.sh/uv/concepts/projects/)围绕 `pyproject.toml` 和 `uv.lock` 展开。下面以一个文本分类器项目 `text-classifier` 为例，展示完整的 uv 工作流。

### 创建项目

```bash
uv init text-classifier
cd text-classifier
```

生成的结构：

```
text-classifier/
├── .python-version
├── pyproject.toml
├── README.md
├── uv.lock
└── hello.py
```

`pyproject.toml` 遵循标准的 [PEP 621](https://peps.python.org/pep-0621/) 格式，不是 uv 专有的——这意味着即使以后不用 uv 了，项目定义依然是可移植的。关于项目初始化的更多选项（比如指定 Python 版本、创建应用 vs 库项目），见[官方项目文档](https://docs.astral.sh/uv/concepts/projects/)。

### 管理依赖

```bash
# 添加依赖（不指定版本 — uv 自动选最新兼容版本）
uv add numpy pandas scikit-learn

# 精确控制版本号
uv add "numpy>=1.24,<2.0"          # 版本范围
uv add "scikit-learn==1.5.0"        # 锁定精确版本
uv add "torch~=2.3.0"               # 兼容版本（>=2.3.0, ==2.3.*）
uv add "pandas>=2.0"                # 最低版本

# 开发依赖
uv add --dev pytest black ruff

# 移除依赖
uv remove numpy
```

版本号语法遵循 [PEP 508](https://peps.python.org/pep-0508/) 规范。常用的版本操作符：

| 操作符 | 含义 | 示例 |
|--------|------|------|
| `>=` | 不低于 | `"numpy>=1.24"` — 1.24 及以上 |
| `<=` | 不高于 | `"numpy<=2.0"` — 2.0 及以下 |
| `==` | 精确版本 | `"torch==2.3.0"` — 只要 2.3.0 |
| `~=` | 兼容版本 | `"pandas~=2.0"` — >=2.0, <2.1 |
| `!=` | 排除版本 | `"numpy!=1.24.0"` — 跳过有 bug 的版本 |
| `>, <` | 严格大小 | `"numpy<2.0"` — 1.x 系列 |

可以组合使用：`uv add "numpy>=1.24,<2.0,!=1.24.3"`。

每次 `uv add` 后，uv 自动更新 `pyproject.toml` 和 `uv.lock`。给 `text-classifier` 加上依赖后，`pyproject.toml` 的 `dependencies` 部分变成：

```toml
[project]
name = "text-classifier"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "numpy>=1.24,<2.0",
    "pandas>=2.0",
    "scikit-learn==1.5.0",
]
```

`uv add --dev` 加的开发依赖写入 `[dependency-groups].dev`，和运行时依赖是分开的。加上 pytest / black / ruff 之后，`pyproject.toml` 的两个依赖区：

```toml
[project]
name = "text-classifier"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "numpy>=1.24,<2.0",
    "pandas>=2.0",
    "scikit-learn==1.5.0",
]

[dependency-groups]
dev = [
    "pytest>=8.0",
    "black>=24.0",
    "ruff>=0.5",
]
```

两者的区别在于**什么场景下被安装**：

```bash
uv sync           # 装 dependencies + dev dependencies（默认，本地开发用）
uv sync --no-dev  # 只装 dependencies，跳过 pytest/black/ruff（CI 用）
```

CI 里用 `--no-dev` 可以省掉不必要的时间和空间，本地直接 `uv sync` 全装就好。

`uv.lock` 则记录了解析后的精确版本（包括所有传递依赖的 hash）。如果想看某个包当前锁定的版本：

```bash
uv tree                    # 查看完整依赖树
uv tree --depth 1          # 只看直接依赖
```

升级某个包到最新兼容版本：

```bash
uv lock --upgrade-package numpy   # 只升级 numpy
uv lock --upgrade                 # 升级全部
```

### 同步环境

```bash
uv sync
```

读取 `uv.lock`，把环境里的包精确同步到锁定版本。别人拉了代码之后，跑一次 `uv sync` 就能拿到完全一致的环境。

### 运行命令

```bash
uv run python train.py         # 运行训练脚本
uv run python -c "import sklearn; print(sklearn.__version__)"
uv run pytest                  # 跑测试
```

不需要先激活 venv。`uv run` 自动使用项目目录下的 `.venv`，写 Makefile 或者 CI 脚本的时候很方便。

### Python 版本管理

uv 内建了类似 pyenv 的 Python 版本管理（详见 [Python versions](https://docs.astral.sh/uv/concepts/python-versions/)）：

```bash
uv python install 3.12    # 安装指定 Python 版本
uv python list             # 查看可安装的版本
uv python pin 3.12         # 为当前项目锁定版本
```

不需要提前手动装 Python，uv 会自动下载。`.python-version` 文件和 `pyproject.toml` 里的 `requires-python` 会一起决定用哪个 Python。

### 工具管理

有些 Python CLI 工具（比如 ruff、pre-commit）不需要捆绑到项目依赖里。uv 提供了类似 pipx 的工具管理模式（[Using tools](https://docs.astral.sh/uv/concepts/tools/)）：

```bash
uv tool install ruff       # 全局安装，自动隔离环境
uv tool list                # 查看已装工具
uvx ruff check .            # 不安装直接运行（uvx = uv tool run）
```

## uv和conda的对比

之前一直用 conda，切换到 uv 之后最大的感受是**快了很多，但也少了一些东西**。下面从几个维度做个对比。

### 安装速度与依赖解析

这是 uv 最大的优势。Rust 实现的解析器加上全局缓存和并行下载，日常 `uv add` 和 `uv sync` 基本是秒级完成。conda 的依赖解析（特别是用默认 channel 的时候）慢是出了名的——加一个包有时要解几分钟。

[uv 官方](https://docs.astral.sh/uv/)宣称比 pip 快 10-100 倍，我在自己机器上的体感是：一个中等规模的深度学习项目，conda 从 `environment.yml` 重建环境大约需要 3-5 分钟，uv 从 `uv.lock` 重建不到 30 秒。

### 依赖管理方式

| | uv | conda |
|---|---|---|
| 依赖声明 | `pyproject.toml`（PEP 621标准） | `environment.yml` 或 `conda.ini` |
| 锁文件 | `uv.lock`（跨平台精确锁定） | 无内置锁文件机制 |
| 包源 | PyPI（Python包） | conda-forge / defaults（Python + 非Python包） |
| 依赖解析器 | Rust实现，快 | 基于SAT solver，慢 |

uv 的 `uv.lock` 是一个跨平台的精确锁定文件，这一点 conda 没有内置的等价物。conda 的 `environment.yml` 可以指定版本范围，但要精确复现通常需要额外导出 `conda list --export`。

### 环境隔离

conda 的环境是全局的，所有环境在一个统一目录下管理（`conda info --envs` 查看）。好处是切换方便，坏处是不同项目的环境容易混。

uv 的环境默认建在项目目录下的 `.venv` 里，天然和项目绑定。这个设计的思路和 npm 的 `node_modules` 类似——项目和环境是一体的。我更喜欢这种方式，删项目的时候环境也跟着删了，不会留下一堆孤儿环境。

### 非Python依赖

这是 conda 真正的护城河。conda 可以管理任何二进制包——Python、R、C 库、CUDA toolkit 等等。比如装个 PyTorch + CUDA：

```bash
conda install pytorch torchvision torchaudio pytorch-cuda=12.1 -c pytorch -c nvidia
```

uv 只能管 Python 包。如果需要 `ffmpeg`、`cmake`、`cuda-toolkit` 这类系统级依赖，要么用系统包管理器（apt/brew），要么继续搭配 conda 使用。这是 uv 目前最大的局限。

### Python版本管理

conda 在创建环境时可以直接指定 Python 版本：

```bash
conda create -n myenv python=3.11
```

uv 通过 `uv python install` + `uv python pin` 实现类似功能。两者用起来差别不大，uv 会在首次使用时自动下载对应 Python 版本。

### 使用场景建议

| 场景 | 推荐工具 | 原因 |
|------|---------|------|
| 纯 Python 项目（Web、ML 训练脚本等） | uv | 快，轻量，`uv.lock` 保证可复现 |
| 需要 CUDA / 非 Python 二进制依赖 | conda（或 conda + uv 混用） | conda 的二进制包生态无可替代 |
| 开源项目 / 团队协作 | uv | `pyproject.toml` + `uv.lock` 跨平台，CI 友好 |
| 数据科学 / 快速实验 | conda | `conda-forge` 生态成熟，一行装全家桶 |
| 已有 conda 项目长期维护 | 保持不变 / 渐进迁移 | 没坏就不修，除非有痛点在推动 |

我自己目前的策略是：新项目优先用 uv，涉及 CUDA 或者需要 conda-forge 上才有的包时继续用 conda。有时候也混用——用 conda 装系统级依赖和 CUDA，用 uv 管理 Python 包。

## 从conda迁移到uv

如果你已经有一个 conda 管理的项目，迁移到 uv 大致分三步。详细的迁移指南可以参考 uv 官方的 [Migration Guide](https://docs.astral.sh/uv/guides/migration/)。

### 1. 导出当前环境依赖

```bash
# 导出 conda 环境中的 pip 依赖
conda list --export | grep -v "^#" | cut -d " " -f 1 > requirements.txt

# 或者只导出 pip 安装的包
pip freeze > requirements.txt
```

也可以用 conda 导出 `environment.yml`：

```bash
conda env export > environment.yml
```

### 2. 初始化uv项目并导入依赖

```bash
uv init                    # 如果还没有 pyproject.toml
uv add -r requirements.txt  # 导入 pip 格式的依赖列表
uv lock                     # 生成 uv.lock
uv sync                     # 同步环境
```

### 3. 处理非 Python 依赖

conda 里装的非 Python 包（cuda-toolkit、gcc、cmake 等）uv 管不了。有几种处理方式：

- **继续用 conda 装系统依赖**：`conda install cuda-toolkit cmake`，然后 Python 的包全部交给 uv。这种方式其实不冲突——只要确保 conda 环境里的 Python 和 uv 用的是同一个版本。
- **用系统包管理器**：macOS 上 `brew install cmake`，Ubuntu 上 `apt install build-essential`。
- **用 Docker**：系统依赖打进镜像，Python 依赖在镜像里用 uv 装。

我个人倾向于第三种（Docker），一来环境最干净，二来 CI 里也好复现。但如果只是本地开发，混用 conda + uv 也没什么问题——反正 conda 就是一堆二进制文件的搬运工，和 pip/uv 并不矛盾。

### 完整迁移示例

假设原项目结构：

```
my-project/
├── environment.yml   # conda 环境定义
└── src/...
```

迁移后：

```bash
# 用 conda 装系统级依赖
conda create -n sys-deps cuda-toolkit cmake gcc -y

# 用 uv 管理 Python 项目
cd my-project
uv init
uv add torch numpy pandas
uv add --dev pytest
uv sync
uv run python src/main.py
```

## 总结

uv 不是什么革命性的东西——它做的事情和 pip / conda 做的是一样的：装包、管环境、锁版本。但它把这些事做得更**快**、更**统一**。

对我个人来说，最大的收益是两点：(1) 不用再等依赖解析了——`uv add` 基本瞬时完成；(2) `uv.lock` 让项目的依赖可复现性有了一个清晰的机制，不像 conda 的 `environment.yml` 那样经常出现"你版本不对"的问题。

当然 conda 仍然是装非 Python 依赖的最方便工具，这一点 uv 目前替代不了。但如果你大部分时间都在写纯 Python 项目，从 conda 切到 uv 的体验提升是实打实存在的。

</div>

<div class="lang-content" data-lang="en">

## Why I Started Using uv

A few open-source projects I've been involved with recently have started using uv as their package manager — `pyproject.toml` files with a `uv.lock` sitting right next to them. I'd been a conda user this whole time, and ~~to be fair, conda does save you a lot of headache when installing non-Python binary dependencies like cudatoolkit~~. But waiting for `conda install` to resolve dependencies made me question my life choices more than once, and environments routinely ballooned to several gigabytes.

So I spent an afternoon going through uv's documentation, got familiar with its common workflows, and wrote it up here. I'll also do a comparison with conda at the end, to help decide which tool fits which scenario going forward.

{% note info %}
This post is based on the official [uv docs](https://docs.astral.sh/uv/) and [conda docs](https://docs.conda.io/projects/conda/en/stable/user-guide/getting-started.html). The uv version at the time of writing is 0.8.x. Some content is also drawn from the Astral team's introductory blog post [uv: The Next-Generation Python Package Manager](https://astral.sh/blog/uv).
{% endnote %}

## What Is uv

uv is a Python environment and package manager written in Rust by [Astral](https://astral.sh) (the team behind [ruff](https://github.com/astral-sh/ruff)). Its core selling point is simple: **it's fast**. Dependency resolution and package downloads are an order of magnitude faster than pip.

The goal is to unify the scattered Python toolchain — pip, venv, pyenv, pipx, poetry, and so on — into a single binary. According to the [official docs](https://docs.astral.sh/uv/), uv works both as a drop-in pip replacement (`uv pip install`) and as a full project manager (`uv init` + `uv add` + `uv sync`).

## Installation

One-liner for macOS / Linux:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Windows:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

Or via package manager:

```bash
brew install uv      # macOS
scoop install uv     # Windows
```

See the official [Installing uv](https://docs.astral.sh/uv/getting-started/installation/) guide for more options.

Verify:

```bash
uv --version
```

It's a single binary under 30 MB, with zero Python runtime dependencies.

## Common Workflows

uv's [project concept](https://docs.astral.sh/uv/concepts/projects/) revolves around `pyproject.toml` and `uv.lock`. To make things concrete, I'll walk through a text classifier project called `text-classifier` as a running example.

### Creating a Project

```bash
uv init text-classifier
cd text-classifier
```

Generates:

```
text-classifier/
├── .python-version
├── pyproject.toml
├── README.md
├── uv.lock
└── hello.py
```

The `pyproject.toml` follows the standard [PEP 621](https://peps.python.org/pep-0621/) format — nothing uv-specific, so the project definition stays portable even if you stop using uv. For more options (specifying Python version, app vs library mode, etc.), check the [official project docs](https://docs.astral.sh/uv/concepts/projects/).

### Managing Dependencies

```bash
# Add dependencies (no version specified — uv picks latest compatible)
uv add numpy pandas scikit-learn

# Precise version control
uv add "numpy>=1.24,<2.0"          # version range
uv add "scikit-learn==1.5.0"        # pin exact version
uv add "torch~=2.3.0"               # compatible release (>=2.3.0, ==2.3.*)
uv add "pandas>=2.0"                # minimum version

# Dev dependencies
uv add --dev pytest black ruff

# Remove a dependency
uv remove numpy
```

Version specifiers follow the [PEP 508](https://peps.python.org/pep-0508/) standard. Common operators:

| Operator | Meaning | Example |
|----------|---------|---------|
| `>=` | at least | `"numpy>=1.24"` — 1.24 and above |
| `<=` | at most | `"numpy<=2.0"` — 2.0 and below |
| `==` | exact | `"torch==2.3.0"` — only 2.3.0 |
| `~=` | compatible | `"pandas~=2.0"` — >=2.0, <2.1 |
| `!=` | exclude | `"numpy!=1.24.0"` — skip a known-buggy version |
| `>, <` | strict | `"numpy<2.0"` — 1.x series only |

You can combine them: `uv add "numpy>=1.24,<2.0,!=1.24.3"`.

Each `uv add` automatically updates `pyproject.toml` and regenerates `uv.lock`. After adding the dependencies above, our `text-classifier` project's `pyproject.toml` looks like:

```toml
[project]
name = "text-classifier"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "numpy>=1.24,<2.0",
    "pandas>=2.0",
    "scikit-learn==1.5.0",
]
```

`uv add --dev` writes dev dependencies to `[dependency-groups].dev`, separate from runtime dependencies. After adding pytest / black / ruff, here's what both sections look like in `pyproject.toml`:

```toml
[project]
name = "text-classifier"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "numpy>=1.24,<2.0",
    "pandas>=2.0",
    "scikit-learn==1.5.0",
]

[dependency-groups]
dev = [
    "pytest>=8.0",
    "black>=24.0",
    "ruff>=0.5",
]
```

The difference is **when they get installed**:

```bash
uv sync           # installs dependencies + dev dependencies (default, for local dev)
uv sync --no-dev  # installs only dependencies, skips pytest/black/ruff (for CI)
```

In CI, `--no-dev` saves time and disk space. For local development, a plain `uv sync` installs everything you need.

`uv.lock` stores the resolved exact versions (including hashes of all transitive dependencies). To check what version a package is currently locked to:

```bash
uv tree                    # full dependency tree
uv tree --depth 1          # direct dependencies only
```

Upgrading a specific package to the latest compatible version:

```bash
uv lock --upgrade-package numpy   # upgrade just numpy
uv lock --upgrade                 # upgrade everything
```

### Syncing the Environment

```bash
uv sync
```

Reads `uv.lock` and syncs installed packages to the exact pinned versions. Someone pulls your code, runs `uv sync` once, and gets an identical environment.

### Running Commands

```bash
uv run python train.py         # run the training script
uv run python -c "import sklearn; print(sklearn.__version__)"
uv run pytest                  # run tests
```

No need to activate the venv first. `uv run` automatically uses the project's `.venv`, which is really handy in Makefiles and CI scripts.

### Python Version Management

uv has built-in Python version management, similar to pyenv (see [Python versions](https://docs.astral.sh/uv/concepts/python-versions/)):

```bash
uv python install 3.12    # install a Python version
uv python list             # list available versions
uv python pin 3.12         # pin the version for the current project
```

You don't need Python pre-installed — uv downloads it on the fly. The `.python-version` file and `requires-python` in `pyproject.toml` together determine which Python to use.

### Tool Management

Some Python CLI tools (ruff, pre-commit, etc.) don't need to be tied to a specific project. uv has a pipx-like tool runner (see [Using tools](https://docs.astral.sh/uv/concepts/tools/)):

```bash
uv tool install ruff       # globally install in isolated env
uv tool list                # list installed tools
uvx ruff check .            # run without installing (uvx = uv tool run)
```

## uv vs conda: A Comparison

I used conda for years before trying uv. The biggest takeaway after switching: **dramatically faster, but definitely missing a few things**. Let me break it down.

### Speed & Dependency Resolution

This is uv's strongest suit. The Rust-based resolver with global caching and parallel downloads means `uv add` and `uv sync` finish in seconds. Conda's dependency resolution — especially with the default channel — is notoriously slow. Adding a single package can sometimes take minutes.

The [uv docs](https://docs.astral.sh/uv/) claim 10-100x speedups over pip. My real-world experience: for a mid-sized deep learning project, conda takes about 3-5 minutes to rebuild an environment from `environment.yml`, while uv rebuilds from `uv.lock` in under 30 seconds.

### Dependency Management

| | uv | conda |
|---|---|---|
| Dependency spec | `pyproject.toml` (PEP 621 standard) | `environment.yml` or `conda.ini` |
| Lock file | `uv.lock` (cross-platform, exact pins) | No built-in lock file |
| Package source | PyPI (Python packages) | conda-forge / defaults (Python + non-Python) |
| Resolver | Rust-based, fast | SAT solver-based, slow |

uv's `uv.lock` is a cross-platform lock file with exact versions. Conda has no built-in equivalent — `environment.yml` can specify version ranges, but exact reproducibility often requires an extra `conda list --export` step.

### Environment Isolation

Conda environments are global — all managed under a single directory (`conda info --envs`). This makes switching easy but means environments from different projects can get mixed up.

uv keeps environments in the project directory under `.venv` by default. It's similar to npm's `node_modules` philosophy — the project and its environment are one unit. I prefer this approach; delete the project, the environment goes with it — no orphaned environments lying around.

### Non-Python Dependencies

This is conda's real moat. Conda manages any binary package — Python, R, C libraries, CUDA toolkit — everything in one place. For example:

```bash
conda install pytorch torchvision torchaudio pytorch-cuda=12.1 -c pytorch -c nvidia
```

uv only handles Python packages. If you need `ffmpeg`, `cmake`, `cuda-toolkit`, or similar system-level dependencies, you'll need a system package manager (apt/brew) or conda alongside uv. This is uv's biggest limitation right now.

### Python Version Management

Conda specifies Python version at environment creation:

```bash
conda create -n myenv python=3.11
```

uv does this via `uv python install` + `uv python pin`. They're roughly equivalent in practice. uv auto-downloads the Python version on first use.

### When to Use Which

| Scenario | Recommended | Why |
|----------|------------|-----|
| Pure Python projects (web, ML scripts, etc.) | uv | Fast, lightweight, `uv.lock` for reproducibility |
| Needs CUDA / non-Python binary deps | conda (or conda + uv) | Conda's binary ecosystem is unmatched |
| Open-source / team collaboration | uv | `pyproject.toml` + `uv.lock` is cross-platform and CI-friendly |
| Data science / rapid experimentation | conda | `conda-forge` is mature, one-line installs for full stacks |
| Long-maintained conda projects | keep as-is / gradual migration | Don't fix what isn't broken |

My current approach: new projects default to uv. If CUDA or conda-forge-specific packages are involved, I stick with conda or mix the two — conda for system-level stuff, uv for Python packages.

## Migrating from Conda to uv

If you've got an existing conda-managed project, migration is roughly a three-step process. The official [Migration Guide](https://docs.astral.sh/uv/guides/migration/) has more detail.

### 1. Export Current Dependencies

```bash
# Export conda environment's pip dependencies
conda list --export | grep -v "^#" | cut -d " " -f 1 > requirements.txt

# Or just pip-installed packages
pip freeze > requirements.txt
```

You can also export the full conda environment:

```bash
conda env export > environment.yml
```

### 2. Initialize uv Project and Import

```bash
uv init                    # if there's no pyproject.toml yet
uv add -r requirements.txt  # import the dependency list
uv lock                     # generate uv.lock
uv sync                     # sync environment
```

### 3. Handle Non-Python Dependencies

Conda-installed non-Python packages (cuda-toolkit, gcc, cmake, etc.) aren't uv's territory. A few ways to deal with this:

- **Keep conda for system deps**: `conda install cuda-toolkit cmake`, then let uv handle all Python packages. These two don't conflict — just make sure conda's Python version and uv's Python version are the same.
- **Use system package manager**: `brew install cmake` on macOS, `apt install build-essential` on Ubuntu.
- **Use Docker**: bake system dependencies into the image, install Python deps with uv inside.

I lean toward the Docker approach personally — cleanest environment, easiest CI reproducibility. But for local dev, mixing conda + uv works perfectly fine. Conda is, at the end of the day, just a binary shipper; there's no real conflict with pip or uv.

### Full Migration Example

Original project structure:

```
my-project/
├── environment.yml   # conda env definition
└── src/...
```

After migration:

```bash
# Use conda for system-level deps
conda create -n sys-deps cuda-toolkit cmake gcc -y

# Use uv for Python project management
cd my-project
uv init
uv add torch numpy pandas
uv add --dev pytest
uv sync
uv run python src/main.py
```

## Closing Thoughts

uv isn't anything revolutionary — it does the same things pip and conda do: install packages, manage environments, pin versions. But it does those things **faster** and more **coherently**.

For me personally, the two biggest wins are: (1) no more waiting for dependency resolution — `uv add` is practically instant; (2) `uv.lock` provides a clean reproducibility mechanism that conda's `environment.yml` often falls short on.

That said, conda remains the most convenient tool for non-Python dependencies, and uv doesn't replace it there. But if you spend most of your time on pure Python projects, the switch from conda to uv is a genuine quality-of-life upgrade.

</div>
