#!/usr/bin/env bash
# ============================================================
# AI-PM ToolKit 一键部署脚本（GitHub 仓库 + GitHub Pages）
# 用法：GITHUB_TOKEN=ghp_xxx ./deploy.sh
#       可选：REPO=仓库名 VISIBILITY=public|private
# Token 仅用于本次命令，不会写入 git 配置或任何文件。
# ============================================================
set -euo pipefail

TOKEN="${GITHUB_TOKEN:-}"
REPO="${REPO:-ai-pm-toolkit}"
VISIBILITY="${VISIBILITY:-public}"
DESC="AI-PM ToolKit — 面向 AI 产品经理的一站式工作台"

if [ -z "$TOKEN" ]; then
  echo "❌ 请先设置 GITHUB_TOKEN"
  echo "   GITHUB_TOKEN=ghp_xxx ./deploy.sh"
  exit 1
fi

API="https://api.github.com"

# 1. 获取当前 Token 对应的 GitHub 用户名
USER=$(curl -sS -H "Authorization: token $TOKEN" "$API/user" | sed -n 's/.*"login"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)
if [ -z "$USER" ]; then
  echo "❌ Token 无效或已过期，请重新生成"
  exit 1
fi
echo "✅ 已登录 GitHub：$USER"

# 2. 创建仓库（已存在则跳过）
HTTP_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -H "Authorization: token $TOKEN" "$API/repos/$USER/$REPO")
if [ "$HTTP_CODE" = "200" ]; then
  echo "ℹ️  仓库已存在：$USER/$REPO"
elif [ "$HTTP_CODE" = "404" ]; then
  IS_PRIVATE="false"; [ "$VISIBILITY" = "private" ] && IS_PRIVATE="true"
  curl -sS -X POST -H "Authorization: token $TOKEN" -H "Content-Type: application/json" \
    -d "{\"name\":\"$REPO\",\"description\":\"$DESC\",\"private\":$IS_PRIVATE}" \
    "$API/user/repos" > /dev/null
  echo "✅ 已创建仓库：$USER/$REPO（$VISIBILITY）"
else
  echo "❌ 检查仓库失败：HTTP $HTTP_CODE"
  exit 1
fi

# 3. 推送代码（禁用 credential helper，避免 Token 被缓存）
git -c credential.helper= push "https://$USER:$TOKEN@github.com/$USER/$REPO.git" HEAD:main
echo "✅ 代码已推送"

# 4. 开启 GitHub Pages（已开启会返回 409，忽略即可）
curl -sS -X POST -H "Authorization: token $TOKEN" -H "Content-Type: application/json" \
  -d '{"source":{"branch":"main","path":"/"}}' \
  "$API/repos/$USER/$REPO/pages" > /dev/null 2>&1 || true

echo ""
echo "========================================"
echo "✅ 部署完成！"
echo "   仓库地址：https://github.com/$USER/$REPO"
echo "   在线体验：https://$USER.github.io/$REPO/"
echo "   （Pages 首次构建约 1–2 分钟生效）"
echo "========================================"
