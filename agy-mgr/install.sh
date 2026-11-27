#!/data/data/com.termux/files/usr/bin/bash
# 在 Termux 里安装修复版 agy-mgr + agy
# 用法: 把 agy-mgr、agy、install.sh 三个文件放同一目录, 在 Termux 里跑:
#   bash install.sh
set -e
cd "$(dirname "$0")"
PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
BIN="$PREFIX/bin"
mkdir -p "$BIN"

for f in agy-mgr agy; do
  if [ ! -f "$f" ]; then echo "错误: 找不到 $f, 请把三个文件放同一目录再跑"; exit 1; fi
done

python3 -m py_compile agy-mgr && echo "agy-mgr 语法 OK"
bash -n agy && echo "agy 语法 OK"

stamp="$(date +%Y%m%d-%H%M%S)"
for f in agy-mgr agy; do
  if [ -f "$BIN/$f" ]; then cp "$BIN/$f" "$BIN/$f.bak.$stamp"; echo "已备份旧版: $BIN/$f.bak.$stamp"; fi
  cp "$f" "$BIN/$f"
  chmod +x "$BIN/$f"
done

echo
echo "安装完成:"
echo "  agy-mgr  -> $BIN/agy-mgr"
echo "  agy      -> $BIN/agy"
echo
for cmd in tmux ttyd proot-distro; do
  if command -v "$cmd" >/dev/null 2>&1; then echo "  [OK] $cmd"; else echo "  [缺] $cmd (网页终端需要, 没装的话点终端会明确报错, 不会给死链接)"; fi
done
echo
echo "启动: agy-mgr web   (默认 http://127.0.0.1:8765, 端口可用 AGY_MGR_PORT 改)"
echo "试试:  agy demo"
echo "旧版备份在 \$PREFIX/bin/*.bak.$stamp, 有问题可拷回去"
