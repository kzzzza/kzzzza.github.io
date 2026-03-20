---
title: 关于Blog          
tags: []                        
index_img: /img/tx.jpg         #文章在首页的封面图
banner_img: /img/tx.jpg    #文章页顶部大图
date: 2026-3-15 00:43:00
author: kzzzza
hide: false                          # 全部页隐藏文章
archive: false                       # 只在首页隐藏
sticky: 100                          # 文章优先级，数字越大在首页越靠前
---

<div class="lang-content" data-lang="zh">

# 关于Blog
{% note success %}
**关于我为什么要整理一个Blog**，由于之前（大概从大一开始），习惯开始使用电子笔记记录各种东西，最一开始是在语雀上记录 ~~并不是由于学生认证有免费会员可以用~~ ，根据现有的数据来看（截至2026.3.15），已经在929天中有414天保持记录，大概产生了55w字的良莠不齐的笔记，包括但不限于课程笔记、Debug记录、工具学习记录等，其中有一些质量较高，但是没有良好的组织形式，同一主题的内容分散在不同文档，也有相当一部分是实验 or debug 过程中记录的，难免存在错误，所以为了将这些记录整理归档，提炼总结一些确实有用的东西，同时分享给感兴趣和有需要的人，决定将其整理归纳到一个blog下

其实原本想在知乎上写的，~~但是由于比较闲希望折腾一些东西~~，并且希望在知乎这种公共平台发布的文章能够有更高的质量，所以决定先在Blog做第一步的整理，之后筛选部分文章投放到知乎。
{% endnote %}

## Blog文章的组织方式

参考了一些优秀的Blog，发现文章的整理归纳大概会分以下几种方法：

- 分类页：把不同的文章放在不同的分组
- 标签页: 每篇文章有多个标签，标签页按照词云的方法展示标签，选择感兴趣的标签阅读相关文章
- 归档页：按照时间顺序展示文章

由于同一个文章可能会同时分到几类中，所以Blog只选用的**标签**和**归档**的方法组织文章

初步的标签分类如下：

- 一类标签：标识文章的类型
  - **Note**: 理论知识的学习笔记、论文阅读笔记等
  - **Exp**：实验记录、项目复现记录等
  - **Tool**:实用工具的学习记录、使用方法或者tips
  - **Bug**：遇到的一些bug的修复方法和总结
- 二类标签：相关领域，以下是一些例子
  - **RL**：强化学习相关
  - **ML**：机器学习相关
  - **Robot**:机器人相关
  - **Linux**:linux系统相关
  - **Others**：其他话题
- 三类标签：视角
  - **Summary**：总结类文章
  - **Focus**：关注一些细节知识点，或者小的bug修复记录
  
## Blog的开发与二次开发记录

- blog基于Hexo框架和Fluid主题开发（链接点击每个页面底部的“Power by Hexo & Fluid”可以查看）
- 在Claude Code辅助下完成：
  - [x] gallery/相册功能
  - [x] 文章双语功能（PS.没有接入自动翻译，目前只是人工翻译并分开显示）
  
</div>

<div class="lang-content" data-lang="en">

# About This Blog
{% note success %}
**Why I decided to build a blog**  
Since my first year of university, I have gotten into the habit of taking digital notes. I started out on Yuque ~~not because of the free student membership~~. According to current statistics (as of March 15, 2026), I have written notes on 414 days out of 929 total days, producing about 550,000 words of notes of varying quality. These include but are not limited to course notes, debugging logs, and tool-learning records.

Some content is decent but poorly organized: topics are scattered across different documents, and many entries were written during experiments or debugging, so they inevitably contain errors. To **organize and archive these notes**, extract genuinely useful content, and share it with those who are interested or in need, I decided to compile them into a blog.

I originally planned to write on Zhihu, ~~but I felt like tinkering with something in my free time~~. Also, I want posts on public platforms like Zhihu to be more polished. So I will first organize and refine drafts on this blog, then select and publish higher-quality articles on Zhihu.
{% endnote %}

## Organization of Blog Posts

After referring to many excellent blogs, I found that articles are usually organized in these ways:

- **Categories**: Group different articles into separate sections
- **Tags**: Each article has multiple tags; tags are displayed in a tag cloud, allowing readers to browse by topic
- **Archive**: Display articles in chronological order

Since one article can belong to multiple categories, this blog uses only **tags** and **archive** for organization.

The preliminary tag system is as follows:

- **Level-1 Tags: Post Type**
  - **Note**: Study notes on theoretical knowledge, paper reading notes, etc.
  - **Exp**: Experiment logs, project reproduction records, etc.
  - **Tool**: Learning records, usage guides, or tips for practical tools
  - **Bug**: Solutions and summaries for bugs I have encountered

- **Level-2 Tags: Field**
  - **RL**: Reinforcement Learning
  - **ML**: Machine Learning
  - **Robot**: Robotics
  - **Linux**：about linux
  - **Others**: another topics

- **Level-3 Tags: Perspective**
  - **Summary**: Summary-style articles
  - **Focus**: In-depth looks at specific details or small bug fixes

## Blog Development & Customization Log

- This blog is built with the **Hexo framework** and **Fluid theme** (you can verify via the “Powered by Hexo & Fluid” link at the bottom of each page).
- Completed with assistance from **Claude Code**:
  - [x] Gallery / photo album feature
  - [x] Bilingual article support (P.S. No auto-translation integrated; all translations are done manually and displayed separately)

</div>