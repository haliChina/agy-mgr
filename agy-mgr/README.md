# agy-mgr 修复版 v2（Web 运行页）

来源：Gemini 分享链接 `share.gemini.google/hhTnfegcpn2M` 里的最终版两段脚本，重写后交付。
文件：`agy-mgr`（Python 管理器 + Web 面板）、`agy`（启动器）、`install.sh`（安装脚本）。

## 安装（Termux 里）

```bash
bash install.sh
agy-mgr web        # 默认 http://127.0.0.1:8765
agy demo           # 进入 ~/projects/demo
```

旧版会自动备份到 `$PREFIX/bin/agy-mgr.bak.<时间>` / `agy.bak.<时间>`。

## 修了什么

| 问题 | 原版 | 修复版 |
|---|---|---|
| 命令注入 | 项目名直接拼进 shell 字符串 | 白名单校验（字母数字开头，仅含字母数字 `._-`，1–64 字符）+ 全程 argv 调用，内层参数用 `shlex.quote` / `%q` 转义 |
| XSS / JS 注入 | `onclick="openTerminal('${name}')"` + `innerHTML` 拼名字 | 前端全用 `createElement` + `textContent` + 事件委托，代码里 0 处 `onclick` / `innerHTML` |
| 单 ttyd 端口 | 每次打开项目都 `pkill` 掉 8766，A 会被 B 杀掉 | 每个项目动态分配一个空闲端口、独立进程，只杀自己的；`tmux kill` 时也只停对应的 ttyd |
| 单线程卡死 | `HTTPServer`，扫目录/打包时整个面板无响应 | `ThreadingHTTPServer` |
| 删除不可逆 | 直接 `shutil.rmtree` | 移入回收站 `$PREFIX/.local/share/agy-mgr-trash/<名>__<时间>`，面板有“回收站”页可恢复，CLI 有 `trash` / `restore` |
| 失败静默 | ttyd/tmux 没装也返回一个打不开的链接 | 启动终端前检查 `tmux` / `ttyd` / `proot-distro`，缺失直接报“缺少依赖：xxx” |
| 历史会话乱读 | `.json` 整个读进内存、`.jsonl` 直接吐原始 JSON | 只读前 64KB，逐行解析消息；`resume` 用文件里的真实 id（有的话），否则用文件名 |
| 统计太慢 | 每次递归扫整个项目含 `node_modules` / `.git` | 跳过 `.git` / `node_modules` / `__pycache__` / `.venv` 等，文件数超 20000 截断 |
| POST 无校验 | 坏 JSON 会抛异常、无长度限制 | JSON 解析失败返回 400，body 上限 1MB |
| 退出不清理 | wake-lock 不释放、ttyd 残留 | Ctrl+C / SIGTERM 时停掉本进程拉起的 ttyd、释放 wake-lock |
| 启动器丢参数 | `agy demo --help` 的参数丢了 | `agy demo --help` 会把参数透传给 agy；项目名同样白名单校验 |

新增小功能：项目改名（面板按钮 / 会同步改 tmux 会话名）、10 秒自动刷新（切到后台时暂停）、面板新增“回收站”页。

## UI 重做

- 去掉紫蓝渐变、毛玻璃、径向光晕、脉冲动画，单强调色工业橙 `#ff4d00`，其余全是黑灰白
- 大卡片改成列表行：一行就是一个项目，名字、路径、文件数、大小、时间、运行态都在一行里
- 顶部不再是玻璃顶栏 + 分段 pill，改成细线标题栏 + 下划线 tab
- 按钮统一成小尺寸文本按钮，主操作只有一个橙色“终端”

## 环境变量

- `AGY_MGR_PORT`：面板端口，默认 `8765`
- `AGY_MGR_HOST`：默认 `127.0.0.1`（只监听本机）
- `AGY_MGR_AUTO_OPEN=1`：启动后自动打开浏览器（默认不自动弹）

## 已知限制（没修的）

- 网页终端仍需 `ttyd`，没装会明确报错，不会假装能打开
- 导出上限 500MB，超过会拒绝；导出跳过 `.git` / `node_modules`
- 面板无登录鉴权，只监听 `127.0.0.1`，别改成 `0.0.0.0` 对外暴露
- 项目名收紧后，旧项目如果名字里有空格、中文、特殊字符，面板会直接跳过不显示，改名成合规名字即可

## 本地实测（2026-11-27，Muse VM）

- `py_compile` / `bash -n` / 前端 JS `node --check` 全部通过
- 模拟 Termux 目录跑起服务：新建 / 改名 / 导出 / 删除进回收站 / 恢复 / 历史会话解析全部 200
- 注入用例 `x$(touch /tmp/pwned)`、`a;touch /tmp/pwned2`、`x$(...)` 启动器：全部被 400 / 拒绝，`/tmp/pwned*` 未生成
- `../../etc/passwd` 路径穿越删除：400 拒绝
- 坏 JSON：400，不会把服务打挂；导出和查项目并发：都 200
- ttyd 未安装时点终端：明确报“缺少依赖：ttyd 未安装”，不给死链接


## v2.1 热修复（2026-11-27）：面板全部按钮点不动

根因：运行页 JS 里两处 `'\n'` 写在 Python 三引号字符串里，Python 运行时把它转成了真正的换行，塞进单引号 JS 字符串里导致整个 `<script>` 解析失败，所有监听器都没挂上。已改成 `'\\n'`，并改用“对实际 served 的页面抽 JS 做 `node --check` + jsdom 点 tab 验证”，不再只查文件文本。

## v2 新增：Web 运行页（“运行” tab）

在面板里直接跟 agy 跑一整轮，不用进终端敲命令：

- 选项目、选模型（下拉来自 `agy models`，拉不到就手动填 slug）、选思考档位 effort、选模式 mode、选超时
- 沙箱默认开（`--sandbox`）；“允许改动”默认关，勾了才加 `--dangerously-skip-permissions`，且会先弹确认
- 输入提示点运行，后台跑 `agy -p --output-format stream-json`，输出经 SSE 流式推到浏览器
- 跑完会存 `conversation_id`，勾“继续上次会话”就能追问（`--conversation <id>`）
- 每项目预设存在 `~/projects/<项目>/.agy-mgr.json`（模型/effort/mode/沙箱/允许改动/超时/上次会话），打开项目自动载入

### 为什么用 -p 而不是 stdin / ACP

- `agy -p` 不读 stdin（第三方实测确认），提示必须走 argv；本程序全程 argv 调用，stdin 强制 DEVNULL，否则会挂起
- `--print-timeout` 只是建议值，本程序另有外部超时（默认 300 秒，可选 600/900）+ 进程组 kill
- 无头模式默认不自动放行工具权限：纯文本能跑，要读写文件/跑命令，需在 agy 设置里放行，或显式勾“允许改动”
- 旧版 agy 可能没有 `--output-format`，会明确报错退出码，请在终端里跑 `agy --version` 核对；ACP 直连是下一步，不在 v2 里

### 防卡死（重点）

- 服务端：每作业最多存 512KB 输出，超出记 `dropped` 并在结束时显示；单行超 64KB 截断；SSE 队列满 2000 时丢最旧的；同时最多 3 个作业
- 浏览器：输出只用 `textContent`（不做 Markdown/高亮），每 200ms 批量刷一次，只显示最近 200KB，工具调用最多显示 50 条，滚动只在贴底时跟随
- 实测（假 agy，20000 行输出）：SSE 共 288KB，服务端存 524288 字符、丢弃 364602 字符，结束状态 done；取消慢作业后进程无残留；注入提示 `hi"; touch /tmp/pwned-run` 未执行
- 提示上限 100000 字符（单个 argv 参数约 128KB）

### 已知限制

- 模型列表依赖 `agy models`，该命令在不同版本输出格式不同，解析失败时 UI 会提示手动填
- `stream-json` 的 `result.response` 与 `text_delta` 可能重复，本程序以 delta 为准，delta 为 0 时才补 response
- 运行页不能替代 TUI 里的 `/mcp`、`/skills`、`/config` 等交互面板，那些仍需进终端
