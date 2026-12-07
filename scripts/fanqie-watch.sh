#!/usr/bin/env bash
# 后台监听番茄书架并同步到博客（由 Windows 计划任务 FanqieBlogSync 在登录时启动）
export PATH="$HOME/.nvm/versions/node/v24.19.0/bin:$PATH"
cd "$HOME/blog-v2" || exit 1
exec node scripts/fanqie-sync.mjs --watch
