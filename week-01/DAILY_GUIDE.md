# Week 1 每日学习指南：SSE 流式原理 & AI 调试工作台

> **本周总耗时**：约 6–7 小时（4 个工作日晚上各 45–60 分钟 + 周末集中 3 小时）  
> **配套项目**：[projects/stage1-ai-workbench](../projects/stage1-ai-workbench)  
> **本周目标**：不依赖任何第三方 AI SDK，用原生 `fetch` + `ReadableStream` 打通「浏览器 ↔ Next.js 后端 ↔ 大模型 API」全链路，彻底吃透流式响应、中断控制与性能指标。

---

## Day 1（约 45 分钟）：跑通脚手架 & 建立 LLM 底层直觉

### 学习内容
1. 搞懂 5 个高频核心概念（读完能用大白话复述）：
   * **Token**：不是“字”，也不是“词”，而是子词（Subword）。中文通常 1 个汉字 ≈ 1–2 Tokens，英文 1 个单词 ≈ 1.3 Tokens。
   * **Context Window（上下文窗口）**：输入（System + 历史对话 + 当前问题）+ 输出的总上限，模型本身**无状态**，所谓“记住上下文”本质是每次把历史消息全量重新发给模型。
   * **Prefill vs Decode**：大模型生成分两步——先一次性阅读理解全部输入（决定 **TTFT 首字延迟**），再一个 Token 一个 Token 往外吐（决定生成速度 **Tokens/s**）。
   * **Temperature / Top-P**：控制采样随机性。代码/JSON/严谨分析建议 `0 ~ 0.3`，头脑风暴/文案创作可用 `0.7 ~ 1.0`。
   * **OpenAI 兼容协议**：目前绝大多数模型厂商（DeepSeek、通义千问、Kimi、OpenRouter、SiliconFlow、Ollama、Gemini 兼容端点等）都支持同一套 `/chat/completions` HTTP 接口。

### 动手任务
- [ ] 进入 `projects/stage1-ai-workbench`，启动开发服务器：
  ```bash
  cd projects/stage1-ai-workbench
  pnpm dev
  ```
- [ ] 在不配 API Key 的情况下（默认内置 **Mock 流式模式**），打开浏览器体验对话，观察右上角 **TTFT、总耗时、字符速率**，并点开 **SSE 原始事件面板** 看看每一个数据块长什么样。
- [ ] 选一个你手头已有或免费额度充足的模型服务（如 DeepSeek、通义千问、SiliconFlow、OpenRouter、Gemini 或本地 Ollama），复制 `.env.example` 为 `.env.local`，填入 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`，重启后切换为真实模型！

---

## Day 2（约 60 分钟）：精读服务端 SSE 流式透传代码

### 学习内容
深入阅读 [src/app/api/chat-raw/route.ts](../projects/stage1-ai-workbench/src/app/api/chat-raw/route.ts)，重点关注 4 个工程细节：
1. **为什么不能在前端直接调大模型 API？**（API Key 泄露风险、无法统一限流/埋点/审计、跨域问题）
2. **什么是 SSE（Server-Sent Events）？**
   * 响应头：`Content-Type: text/event-stream; charset=utf-8`、`Cache-Control: no-cache, no-transform`
   * 格式规范：每个事件以 `data: <payload>\n\n` 结尾（注意是两个换行符 `\n\n`）。
3. **Node / Web Streams 中的粘包与半包问题（非常重要！）**
   * 网络传输的 `Uint8Array` chunk **不会**按行对齐！一个 JSON 可能被劈成两半，分两次到达。
   * 看看代码里如何用 `buffer` 缓存未读完的残留字符串 + `TextDecoder({ stream: true })` 处理多字节中文字符不被截断。
4. **客户端断开时的级联取消**：如何把 `request.signal` 透传给上游 `fetch`，防止用户点“停止”后服务端还在傻傻花钱跑模型。

### 动手练习（在笔记中回答 / 改代码验证）
- [ ] 思考：如果 `new TextDecoder().decode(value)` 忘了传 `{ stream: true }`，中文流式输出时会出现什么 Bug？
- [ ] 打开浏览器 DevTools → Network → 点击 `/api/chat-raw` → 切换到 **EventStream** 标签页，观察真实的 SSE 帧流转。

---

## Day 3（约 60 分钟）：精读前端消费流、中断与状态同步

### 学习内容
深入阅读 [src/components/AiWorkbench.tsx](../projects/stage1-ai-workbench/src/components/AiWorkbench.tsx) 与 [src/lib/sse.ts](../projects/stage1-ai-workbench/src/lib/sse.ts)：
1. 为什么聊天请求用 `fetch` POST + `response.body.getReader()`，而不是浏览器自带的 `EventSource`？（`EventSource` 只支持 GET 且不易传长消息体和自定义 Header）
2. 如何用 `AbortController` 实现丝滑的「停止生成」，并在 catch 中区分 `AbortError`（用户主动取消，保留已生成内容）和真实网络错误。
3. 如何精准测量前端视角的 **TTFT（Time to First Token）** 和生成速率。

### 动手练习
- [ ] 在工作台中发送一个长回答请求（如“请详细写一份 React 性能优化清单”），生成到一半点击「停止生成」，观察：
  1. 已输出的内容是否保留？
  2. 服务端终端日志是否立刻中断了上游请求？
- [ ] 尝试把 System Prompt 改成不同角色（如“只用 JSON 回复”“毒舌前端架构师”），感受 System Prompt 对输出风格的强控制力。

---

## Day 4（约 45 分钟）：理解多轮上下文与 Token 成本意识

### 学习内容
1. 在 Network 面板查看第 1 轮、第 2 轮、第 3 轮请求发出的 `messages` 数组——直观看到**上下文体积是如何随轮次线性（总费用平方级）增长的**。
2. 了解真实接口返回的 `usage` 字段（`prompt_tokens`、`completion_tokens`、`total_tokens`），注意：在 OpenAI 兼容流式接口中，需要额外传 `stream_options: { include_usage: true }` 才会在最后一个 chunk 返回精确 Token 数。

### 动手练习
- [ ] 查阅你所接入模型厂商的 API 文档，确认它是否支持 `stream_options: { include_usage: true }`，并在代码中验证最后一个 SSE chunk 里能否拿到 `usage`。

---

## 周末实战（约 2.5–3 小时）：改造你的 AI 调试工作台

从以下 **3 个递增小任务** 中至少完成前 2 个（全部完成更佳）：

### 任务 A：新增「重新生成（Retry）」与「清空并导出 Markdown」
- [ ] 在最后一条助手消息下方增加「重新生成」按钮：移除最后一条 assistant 消息，用相同历史记录重新发起流式请求。
- [ ] 新增「导出对话」按钮：将当前 System Prompt + 全部对话记录拼接为 `.md` 文件并触发浏览器下载。

### 任务 B：接入真正的 Token Usage 展示 + 预估费用
- [ ] 后端 `route.ts` 在向上游请求时传入 `stream_options: { include_usage: true }`，把 `usage` 通过自定义 SSE 事件透传给前端。
- [ ] 前端顶部指标栏显示本轮 `Prompt Tokens / Completion Tokens` 以及累计消耗。

### 任务 C（进阶挑战）：实现「上下文滑动窗口」开关
- [ ] 在左侧参数栏增加「最大携带历史轮数（如最近 3 轮 / 6 轮 / 全部）」。
- [ ] 发送请求前在前端按轮数裁剪历史消息（始终保留 System Prompt + 最近 N 轮对话），并实时显示当前实际发送的估算字符/Token 数。

---

## Week 1 复盘自检（全部打勾即可进入 Week 2）

- [ ] 我能不看参考资料，口述一次流式问答从浏览器到模型再回到浏览器的完整过程。
- [ ] 我理解了 SSE 粘包/半包处理和 `TextDecoder({ stream: true })` 的必要性。
- [ ] 我成功接入了至少一个真实大模型 API，并实现了中断、重试和 Token/延迟统计。
- [ ] 我把本周代码 commit 到了 Git，并写下了至少 5 条踩坑或收获记录。
