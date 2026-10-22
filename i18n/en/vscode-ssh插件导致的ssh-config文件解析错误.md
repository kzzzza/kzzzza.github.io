---
source: source/_posts/vscode-ssh插件导致的ssh-config文件解析错误.md
source_hash: 710e8fe2e7a62b84357ec8a92ad93b6bd5ed518c6cfb68682d806fa8869d31f0
title: VS Code Remote-SSH Causing Git Push Failure
lang: en
translator: deepseek/deepseek-v4-pro
translated_at: '2026-10-22'
reviewed: false
---

## Recording a Git Push Failure Caused by VS Code Remote-SSH

### Problem Description

Today, when using Git Push in VS Code, the following error suddenly appeared:

```bash
> git push origin master:master
/Users/xxx/.ssh/config line 6: invalid time value.
/Users/xxx/.ssh/config line 7: integer value invalid.
/Users/xxx/.ssh/config line 8: unsupported option
/Users/xxx/.ssh/config: terminating, 3 bad configuration options
fatal: Could not read from remote repository.
```

### Cause Analysis

After troubleshooting, I found that the problem was in the `~/.ssh/config` configuration file.

Previously, when I used the **Add New SSH Host** feature built into the VS Code Remote-SSH extension to add a remote host, the extension automatically rewrote the SSH configuration file, causing the spaces between some configuration items and their end-of-line comments to be lost.

The error was as follows:

The original configuration looked like this:

```sshconfig
Host *
    ServerAliveInterval 60 # 每 60s 发一次心跳
    ServerAliveCountMax 3 # 连续 3 次无响应才断开
    AddKeysToAgent yes # 自动把密钥加入 ssh-agent
```

After adding a host with the SSH extension, the extension automatically rewrote the .ssh/config file, and after processing it became the following format:

```sshconfig
Host *
    ServerAliveInterval 60# 每 60s 发一次心跳
    ServerAliveCountMax 3# 连续 3 次无响应才断开
    AddKeysToAgent yes# 自动把密钥加入 ssh-agent
```

Because the parameter values were directly connected to `#`, OpenSSH could not parse the configuration items correctly, which caused SSH initialization to fail, which in turn affected Git Push, and the SSH extension also became unusable.
