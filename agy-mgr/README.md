# agy-mgr 修复版 v3（用量统计 / 运行记录 / 工具时间线）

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

## v3 新增（2026-11-27）：用量统计、运行记录、工具调用时间线

### A. 用量统计

- 从 `stream-json` 的 `step_update` / `result` 事件里取 `usage`，做防御性归一化：输入认 `input_tokens` / `inputTokens` / `prompt_tokens` / `input`，输出认 `output_tokens` / `outputTokens` / `completion_tokens` / `output`，缓存认 `cached_tokens` / `cachedTokens` / `cache_read_input_tokens` / `cacheRead` / `cache_read`，总量认 `total_tokens` / `totalTokens` / `total`；缺失按 0 计，数字字符串会被解析（如 `"1200"`→1200），只有非数字字符串、负数、布尔、NaN/inf 按 0 计
- 口径策略（v3.1）：运行中同时维护 usage_max（每字段历史最大值）与 usage_sum（各事件上报值直接求和）；结束时按优先级定最终值：(1) result 事件自带 usage 且各字段都不小于 result 到达前见过的最大值（符合“最终累计值”的样子）→ 以 result 为准；(2) 任一字段出现过回落（后值 < 前值）→ 用 usage_sum；(3) 否则用 usage_max。直播显示在 result 到达前用 usage_max，到达后切到最终值；累计文件只写最终值
- 运行页 meta 行显示两行：本次（输入 X · 输出 Y · 缓存 Z · 耗时 Ts）和累计（输入 X · 输出 Y · 缓存 Z · 共 N 次），数字千分位
- 每项目累计存 `~/projects/<项目>/.agy-mgr-usage.json`：`{input, output, cached, runs, updated_at}`，运行结束（done / error / cancelled 都算一次）后累加落盘；`GET /api/usage?name=…` 查询

### B. 运行记录

- 每次运行结束写一条记录到 `~/projects/<项目>/.agy-mgr-runs.json`（JSON 数组，最新在前，上限 50 条，超了丢最旧的）
- 记录字段：`id`（8 位 hex）、`started_at` / `ended_at`、`duration_ms`、`model` / `effort` / `mode`、`status`（done / error / cancelled / timeout）、`prompt`（截断 2000 字符）、`response`（截断 8000 字符）、`usage`（本次归一化后）、`tools`（`[{name, duration_ms}]`）、`conversation_id`
- 写文件是原子操作（写临时文件再 rename）；损坏的 JSON 读到时按空列表处理，不会让一次运行失败
- 路由：`GET /api/runs?name=…`、`POST /api/runs/delete`（`{name, id}`）、`POST /api/runs/clear`（`{name}`），name 校验复用项目名白名单
- 前端：运行视图控制台下方“运行记录”区，共用项目选择框；每条显示时间、模型、状态徽标、用量行、prompt 摘要，response 用 `<details>` 展开；“续聊”把该记录的 `conversation_id` 写回项目预设并勾选“继续上次会话”，“删除”删一条；运行结束和切换项目时自动刷新

### C. 工具调用时间线

- 后端 job 维护 tools 列表，每项 `{name, status: running|done, duration_ms, detail}`（`tool_info` 字符串化后截断 500 字符）
- `step_update` 解析：带 `tool_name` / `tool_info` 时，没有同名 running 项就新建 running 项；`state` 含 completed / done / success / finished（大小写不敏感）时把同名 running 项标为 done 并算耗时；新工具开始时把之前未结束的 running 项标为 done；`result` 到达或作业结束时把所有 running 项收尾为 done
- SSE 增加 `tool` 事件，带更新后的单项和它在列表里的 `index`，前端按 index 原地更新，不追加重复行；DOM 最多保留 50 行，超了丢最旧的并在顶部注明
- 取消时工具项也会被收尾（`cancel_requested` 归一化：点过取消后，run 线程后到的 error / timeout finish 一律归为 cancelled，不会把记录翻回 error）

### v3 实测（2026-11-27，Muse VM，fake-agy）

- API 级 56 项全过：usage 三种键名写法（snake / camel / prompt_tokens+cache_read_input_tokens）各跑一次，done 事件和状态查询的 usage 全部归一化正确，累计落盘三轮后为输入 4,000 · 输出 1,000 · 缓存 550 · 共 3 次；运行记录写入/列表/删除/删不存在的 id / 非法 id 400 / 损坏文件按空处理且后续运行照常写记录/清空；取消慢作业后状态 cancelled、进行中的 read_file 被收尾为 done（459ms）、记录为 cancelled、累计 runs +1、无 fake-agy 进程残留；50 条上限直接测模块：写 55 条后剩 50 条，最新在前；归一化边界（非数字字符串/负数/None/布尔/NaN/inf/非 dict）按 0 计，数字字符串 `"1200"` 解析为 1200
- 回归：models 4 个、preset 保存、HUGE 20000 行（服务端存 524288 字符、丢弃 364602 字符、done）、注入提示 `hi"; touch /tmp/pwned-run3` 未执行
- 前端（served 页面抽 JS `node --check` + jsdom）：零 JS 错误；运行记录渲染 2 条（用量千分位、状态徽标、`<details>` 回复、续聊/删除按钮）；点“续聊”调了 `/api/preset/save` 并勾选继续上次会话；点“删除”调了 `/api/runs/delete`；模拟 tool 事件：同 index 重复更新不产生重复行，read_file 进行中→完成（12 毫秒），done 后 meta 显示本次/累计两行

### v3 已知局限

- usage 口径按 v3.1 策略自动判定（result 权威 / 回落则求和 / 否则取最大）；残留歧义：若某版本混用两种口径（如累计步进后 result 只报最后一轮的量），会被判定为增量而求和，可能高估；result 字段缺失时按回落与否取 sum 或 max 补齐
- 工具 duration 在事件间隔小于 1ms 时显示 0 毫秒（fake-agy 实测如此，真机上一般是几十毫秒以上）
- 工具时间线 DOM 上限 50 行是按行数计，log 行也占名额

## v3.1 修复（2026-11-27）：对抗审查抓出的 3 个 blocker + 4 条建议

- **B1 并发落盘竞态**：`_accumulate_usage` / `_upsert_run_record` 原先无锁读-改-写，3 线程并发只剩 1 份。现用量文件与运行记录文件的所有读写（累加/upsert/删除/清空/读）共用同一把 `_persist_lock`（RLock），读-改-写全程持锁；clear 与 finish 的写盘走同一把锁，TOCTOU 一并堵住。复验（模块级 3 线程 barrier）：并发累加后 input 300 / runs 3，并发 upsert 后 3 条记录都在
- **B2 usage 口径**：旧实现按字段取最大值合并，增量口径下会低估（fake-agy2 三步 100/200/150 只得 200）。现按上文口径策略：同时维护 usage_max 与 usage_sum，结束时 result 一致则权威、回落则求和、否则取最大；直播 result 前用 max、到达后切最终值；累计文件只写最终值。复验（HTTP 级 fake-agy2）：增量三步 done usage 为 input 450 / output 60，累计文件 input 450 / output 60 / runs 1；累计口径（100→300→450）仍取最大 450；result 更大时（如 500）优先，累计文件两轮后为 950 / 95 / runs 2
- **B3 只有 completion 的工具丢失**：`note_tool(done=True)` 找不到同名 running 项时直接 return。现新建一条已完成项（started_at 与结束时间相同、duration_ms 0、detail 照常截断 500 字符），正常发 SSE tool 事件、进快照、进记录。复验（HTTP 级 fake-agy2）：单 completion 事件（bash）有 SSE tool 事件、快照 tools 有 bash、记录 tools 有 bash
- **建议**：`GET /api/usage` / `/api/runs` 非法项目名改回 400（与 /api/preset 一致，`load_usage` / `load_runs` 不再吞 validate_name 的 ValueError，损坏文件仍按零值/空列表处理）；README 修正归一化表述（数字字符串会被解析）；`updateToolRow` 对已被 cap 丢弃的 index 的迟到更新直接跳过，不重建行打乱顺序（jsdom 复验：57 条工具事件后 50 行，idx 0 的迟到更新后仍 50 行、首行仍为 tool7，idx 56 的正常更新仍可完成）；clear/delete 与 finish 的写盘走同一把锁（见 B1）
- **实现说明**：usage_sum 取各事件上报值直接求和，而非字面 delta=max(0, 当前-上次)——按字面式子算 fake-agy2 三步只得 100+100+0=200，与审查要求的真实合计 450 矛盾；直接求和才是增量语义，累计语义由 usage_max 覆盖
