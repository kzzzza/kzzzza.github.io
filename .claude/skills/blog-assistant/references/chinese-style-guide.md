# Chinese Writing Style Guide

When writing Chinese content for the blog, choose one of these four styles. Each produces a noticeably different reading experience — the choice depends on the post type and the user's intent.

---

## 1. 个人随笔风 (Personal Essay)

**Canonical example**: `source/_posts/Introduce_of_blog.md` — the user's natural writing style.

**Voice**: First-person "我" throughout. Personal, candid, like writing in a diary or chatting with a friend.

**Traits**:
- Casual, conversational sentence rhythm — short to medium length, no academic jargon
- Uses `~~strikethrough~~` for humorous asides and self-deprecating humor
- Uses `{% note success %}`, `{% note info %}` tags for highlighted blocks
- Explains personal motivation: "由于最近...", "其实原本...", "决定..."
- Uses casual connectives: "大概"、"其实"、"由于"、"不过"、"反正"
- Short paragraphs, frequent line breaks — easy to scan
- Can use `- [x]` checklists for summaries
- Doesn't over-explain — assumes reader shares context
- Candid admissions of uncertainty or trade-offs ("我个人倾向于...")

**Example snippet**:
```
最近参与的一些开源项目开始用 uv 作为包管理器，之前一直是用 conda 的，
~~不得不说 conda 在装 CUDA 的时候确实省心~~，但每次 `conda install`
都要等到怀疑人生。于是花了一个下午翻了翻文档，记录在这里。
```

**Best for**: Tool notes, experience sharing, blog meta-posts, opinion pieces, anything where the personal perspective adds value.

---

## 2. 技术教程风 (Technical Tutorial)

**Voice**: Impersonal or collective "我们". Clear, instructional, step-by-step.

**Traits**:
- Structured sections with numbered steps or sequential headings
- Heavy use of code blocks with comments explaining each step
- Tables for comparisons and reference
- Bullet points for key takeaways
- Minimal personal commentary — focus on WHAT and HOW
- Precise technical terms without colloquialisms
- "首先...然后...最后..." progression patterns
- May include prerequisites, expected output, troubleshooting sections

**Example snippet**:
```
## 安装

一行命令即可完成安装（macOS / Linux）：

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

安装完成后验证版本：

```bash
uv --version
```

如果遇到权限问题，可以使用 `brew install uv` 替代。
```

**Best for**: Tool setup guides, how-to posts, configuration walkthroughs, CLI tool references.

---

## 3. 学术笔记风 (Academic Notes)

**Voice**: Formal, impersonal. Avoids "我" — uses passive constructions or "本文". Precise and rigorous.

**Traits**:
- Formal definitions before examples
- Math formulas (MathJax `$$` / `$`) used freely
- Inline citations in brackets (e.g., `[Dayan1993]`, `[Barreto2017]`)
- Structured: 摘要 → 背景 → 方法 → 结果 → 讨论
- Connective phrases: "具体而言"、"值得注意的是"、"进一步地"、"这揭示了"
- Avoids colloquialisms, humor, strikethrough, and note tags
- Tables and figures with numbered captions
- Long paragraphs with layered reasoning

**Example snippet**:
```
## 摘要

Dayan (1993) 提出后继表征（Successor Representation, SR），将状态
的表征从空间坐标转换为时间邻近性度量。具体而言，状态 $i$ 的 SR
定义为在当前策略下未来访问各状态的期望折扣次数：

$$M = (I - \gamma P)^{-1}$$

这一形式化将时间信用分配问题吸收进了表征本身，为后续的后继特征
（Barreto2017）、前向-后向表征（Touati2021）等工作奠定了基础。
```

**Best for**: Paper reading notes, theory summaries, literature surveys, research logs.

---

## 4. 实验记录风 (Experiment Log)

**Voice**: First-person "我" but fact-oriented. Records what happened, not what it means.

**Traits**:
- Process-oriented sections: 环境 → 方法 → 步骤 → 结果 → 问题
- Objective observations: "观察到..."、"出现了..."、"经过X次实验后..."
- Command-line logs and terminal output included verbatim
- Error messages and stack traces preserved
- Screenshots and plots referenced inline
- Informal but factual — "大概跑了3小时" is fine
- Checklist format for reproduction steps
- Can include lessons learned at the end

**Example snippet**:
```
## 实验环境

- GPU: RTX 4090 × 1
- Python: 3.10
- CUDA: 12.1
- PyTorch: 2.3.0

## 复现步骤

1. 克隆仓库并安装依赖
2. 下载预训练权重
3. 运行训练脚本，大约3小时后收敛

## 遇到的问题

训练初期 loss 不下降，排查后发现是学习率过大（1e-3），调整为 1e-4 后正常。
```

**Best for**: Project reproduction records, experiment logs, bug fix records, benchmark reports.

---

## Quick Reference

| Style | Pronoun | Tone | `~~s~~` | `{% note %}` | Formulas | Best for |
|-------|---------|------|---------|-------------|----------|----------|
| 个人随笔风 | 我 | Casual | Yes | Yes | Rare | Tool notes, sharing |
| 技术教程风 | 我们/无 | Neutral | No | Optional | Rare | How-to guides |
| 学术笔记风 | 本文/无 | Formal | No | No | Yes | Paper notes, theory |
| 实验记录风 | 我 | Factual | Optional | Optional | Optional | Experiment logs |
