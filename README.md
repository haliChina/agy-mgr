# agy-mgr

在 Android Termux 里跑 Google Antigravity CLI（`agy`）的配套工具，两个工件：

## 1. agy-mgr — 本地 Web 管理面板

见 [`agy-mgr/`](agy-mgr/)。

- 项目管理：创建 / 改名 / 导出 / 删除（进回收站，可恢复）
- 每个项目独立的 ttyd 终端端口，不互相抢
- **运行页**：在 Web 里选模型、档位（effort）、模式，输入提示，流式看 `agy` 的输出；输出做了截断和节流，不会把浏览器卡死
- 高危问题已修：项目名命令注入、XSS、单线程卡死、误删不可逆、缺依赖静默失败等

安装（Termux 里）：

```bash
pkg install unzip -y
curl -L -o agy-mgr.zip https://github.com/haliChina/agy-mgr/archive/refs/heads/main.zip
unzip -o agy-mgr.zip && cd agy-mgr-main/agy-mgr && bash install.sh && agy-mgr web
```

然后打开 http://127.0.0.1:8765。要求 `agy` 已在 proot-distro 的 Ubuntu 里装好并登录。

## 2. ttyd-mobile-keys — ttyd 移动端方向键（油猴脚本）

见 [`ttyd-mobile-keys/`](ttyd-mobile-keys/)。

手机浏览器打开 ttyd 终端时没有上下左右键，没法操作 `agy` 的 TUI（如 Switch Model）。这个脚本加一个悬浮键盘：↑↓←→、回车、Esc、Tab、Ctrl+C、PgUp、PgDn。

- 按键直接走 ttyd 的 WebSocket 发，不依赖输入框焦点
- 按钮不抢焦点，点它不会把手机键盘点没
- 只在 `127.0.0.1` / `localhost` 的 ttyd 页面上出现

在装有 Tampermonkey 的浏览器里打开 [`ttyd-mobile-keys/ttyd-mobile-keys.user.js`](ttyd-mobile-keys/ttyd-mobile-keys.user.js) 安装，刷新 ttyd 页面即可。

## License

MIT
