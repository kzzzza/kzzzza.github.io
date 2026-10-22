---
source: source/_posts/vscode-ssh插件导致的ssh-config文件解析错误.md
source_hash: 3b7b30acf7782f80d78b65c02bc0c3b274fbf71c67384e2c2b390a348cc50505
title: VS Code Remote-SSH Causing Git Push Failure
lang: en
translator: deepseek/deepseek-v4-pro
translated_at: '2026-10-22'
reviewed: false
---

### Problem Description

Today, while using Git Push in VS Code, the following error suddenly appeared:

```bash
> git push origin master:master
/Users/xxx/.ssh/config line 6: invalid time value.
/Users/xxx/.ssh/config line 7: integer value invalid.
/Users/xxx/.ssh/config line 8: unsupported option
/Users/xxx/.ssh/config: terminating, 3 bad configuration options
fatal: Could not read from remote repository.
```

### Cause Analysis

After investigation, the issue was traced to the `~/.ssh/config` configuration file.

Previously, when I used the **Add New SSH Host** feature built into the VS Code Remote-SSH plugin to add a remote host, the plugin automatically rewrote the SSH configuration file, causing the spaces between some configuration items and their end-of-line comments to be lost.

The error is as follows:

The original configuration looked like this:

```sshconfig
Host *
    ServerAliveInterval 60 # 每 60s 发一次心跳
    ServerAliveCountMax 3 # 连续 3 次无响应才断开
    AddKeysToAgent yes # 自动把密钥加入 ssh-agent
```

After using the SSH plugin to add a host, the plugin automatically rewrote the .ssh/config file, and after processing it became the following format:

```sshconfig
Host *
    ServerAliveInterval 60# 每 60s 发一次心跳
    ServerAliveCountMax 3# 连续 3 次无响应才断开
    AddKeysToAgent yes# 自动把密钥加入 ssh-agent
```

Because the parameter values are directly connected to `#`, OpenSSH cannot correctly parse the configuration items, which causes SSH initialization to fail, thereby affecting Git Push, and the SSH plugin also becomes unusable.
