# 前端工程师的 AI 应用全栈学习计划（16 周实战版）

> **目标方向**：AI 应用开发 / AI 全栈（LLM、RAG、Agent、AI 原生交互）  
> **个人画像**：熟练 JS/TS 与前端框架，了解基础 Node.js，调过基础大模型 API  
> **学习节奏**：每周 5–8 小时（工作日 2–3 小时学原理与拆代码 + 周末 3–5 小时实战项目）  
> **核心原则**：**TypeScript 优先、项目驱动、先原生手写再上框架、发挥前端交互护城河**

---

## 总进度看板

- [ ] **阶段一（第 1–4 周）**：LLM 工程基础 & AI 原生前端交互 → 项目：`stage1-ai-workbench`
- [ ] **阶段二（第 5–8 周）**：RAG 知识库与检索工程 → 项目：`stage2-rag-wiki`
- [ ] **阶段三（第 9–12 周）**：Agent、Tool Calling 与 MCP 生态 → 项目：`stage3-dev-agent`
- [ ] **阶段四（第 13–16 周）**：评测（Evals）、可观测性与生产上线 → 项目：线上作品集收官

---

## 阶段一（第 1–4 周）：LLM 工程基础 & AI 原生前端交互

**阶段目标**：告别“玩具对话 Demo”，掌握稳定可控的大模型工程调用与产品级流式/生成式 UI。

### Week 1：流式协议、SSE 底层原理与可观测调试台
> 详细任务见 [week-01/DAILY_GUIDE.md](./week-01/DAILY_GUIDE.md)

- [ ] 理解 LLM 推理基本直觉：Token 切分、Context Window、Prefill vs Decode、TTFT（首字延迟）与吞吐（Tokens/s）
- [ ] 理解 OpenAI 兼容协议（`/v1/chat/completions`）及常见参数（`temperature`、`top_p`、`max_tokens`、`stop`）
- [ ] 用原生 `fetch` + `ReadableStream` + `TextDecoder` 实现服务端到前端的 SSE 流式透传（不依赖黑盒封装）
- [ ] 实现前端 `AbortController` 随时中断生成、错误重试、TTFT/总耗时/字符速率统计
- [ ] 跑通本仓库脚手架 [projects/stage1-ai-workbench](./projects/stage1-ai-workbench) 并接入真实大模型 API

### Week 2：Prompt 工程方法论 & Structured Outputs（结构化输出）
- [ ] 掌握系统提示词（System Prompt）结构化设计：角色、边界、输出格式、Few-shot 示例、拒答策略
- [ ] 掌握 `JSON Schema` / `Zod` 约束模型输出强类型结构，彻底解决前端 JSON 解析崩溃问题
- [ ] 了解 Prompt Caching（提示词缓存）原理与降本提速实践
- [ ] **周末实战**：在 `stage1-ai-workbench` 中新增「需求/技术方案结构化拆解」模式，用 Zod 校验模型输出并渲染结构化卡片（任务拆解、风险点、工时估算）

### Week 3：引入 Vercel AI SDK 与 Generative UI（生成式界面）
- [ ] 对比原生 SSE 实现与 **Vercel AI SDK**（`ai` + `@ai-sdk/react`）的设计差异，理解 SDK 帮我们解决了哪些脏活累活
- [ ] 掌握基于 Tool Call 驱动前端组件渲染的 **Generative UI** 模式（让模型不仅回文本，还能渲染图表、表格、确认表单）
- [ ] 掌握生产级 Markdown 流式渲染优化（防闪烁、代码块语法高亮与复制、未闭合标签处理）
- [ ] **周末实战**：为工作台增加「数据/方案可视化」能力，输入 CSV/JSON 或业务描述，动态渲染统计图表与交互式表格

### Week 4：多模型切换、上下文管理与阶段复盘
- [ ] 掌握主流模型定位与选型策略（轻量快模型 vs 强推理 Reasoning 模型 vs 多模态模型）
- [ ] 实现多轮对话上下文裁剪策略（滑动窗口 / 摘要压缩）与前端本地持久化（IndexedDB / LocalStorage）
- [ ] **周末实战**：完善 `stage1-ai-workbench`（支持多模型对比、导出 Markdown 报告），写一篇阶段一技术复盘笔记

**阶段一验收标准**：
- 能独立用 TS 全栈实现无闪烁流式对话、中断、重试、结构化输出与至少 2 种 Generative UI 卡片。
- 能清晰讲出 SSE 数据流从模型服务端 → Node Route Handler → 浏览器渲染的完整链路。

---

## 阶段二（第 5–8 周）：RAG（检索增强生成）与知识库系统

**阶段目标**：解决大模型“不懂私有数据”和“一本正经胡说八道（幻觉）”的问题，掌握主流检索工程套路。

### Week 5：Embedding、向量检索与 pgvector 入门
- [ ] 理解 Embedding（向量嵌入）与余弦相似度直觉
- [ ] 使用 Docker 启动 PostgreSQL + `pgvector`（或 Supabase / Neon 托管实例）
- [ ] 写脚本完成：文本 → 调用 Embedding API → 存入 `pgvector` → 相似度 Top-K 查询

### Week 6：文档解析与 Chunking（切分策略）
- [ ] 掌握 Markdown / PDF / 网页正文解析与清洗
- [ ] 对比固定长度切分、重叠窗口（Overlap）、按 Markdown 标题层级切分的检索效果差异
- [ ] **周末实战**：在 `stage2-rag-wiki` 中实现文档上传与「分块预览调试器」（前端直观看到文档被切成了哪些块、每块 Token 数）

### Week 7：检索质量进阶（Hybrid Search + Rerank + Query 改写）
- [ ] 理解纯向量检索的盲区（专有名词、错误码、精确变量名匹配差）
- [ ] 实现 **Hybrid Search（向量检索 + 全文关键词 BM25/tsvector + RRF 融合排序）**
- [ ] 理解并接入 **Rerank（重排序模型）**，以及多轮对话下的 Query 改写（指代消解）

### Week 8：引用溯源 UI（Citations）与阶段二收官
- [ ] 设计 Prompt 让模型严格依据检索上下文回答，并输出 `[1]`、`[2]` 引用角标；无依据时明确拒答
- [ ] **周末实战**：前端实现可点击的引用角标（Hover 预览片段、点击侧边栏高亮定位原文），完成 `stage2-rag-wiki`

**阶段二验收标准**：
- 上传自己的技术笔记或开源项目文档，能够准确回答细节问题并精准高亮原文出处；问无关问题时能克制幻觉。

---

## 阶段三（第 9–12 周）：Agent（智能体）、Tool Calling 与 MCP 生态

**阶段目标**：让 AI 从“只给建议”进化为“能查信息、能调用工具、能安全执行多步任务”。

### Week 9：手写极简 Agent Loop（吃透 ReAct 本质）
- [ ] 深入理解 Function / Tool Calling 的完整请求与响应协议
- [ ] **不借助框架**，用不到 150 行 TypeScript 手写一个 ReAct Agent Loop（思考 → 工具调用 → 注入工具结果 → 迭代直到完成，带最大步数保护）
- [ ] 为 Agent 实现 3 个实用工具（如：查天气/网页抓取、读本地文件、执行安全计算）

### Week 10：MCP（Model Context Protocol）协议实战
- [ ] 理解 MCP 架构（Host / Client / Server、Tools / Resources / Prompts）
- [ ] 使用 `@modelcontextprotocol/sdk` 用 TypeScript 从零编写 1 个自定义 MCP Server（例如封装你自己的笔记库或常用研发查询接口）
- [ ] 将你的 MCP Server 接入本地 Agent 或 AI IDE（Cursor / Antigravity / Claude Desktop）验证复用

### Week 11：Workflow 编排模式 vs 自主 Agent + 记忆机制
- [ ] 学习 Anthropic《Building Effective Agents》核心思想：Routing、Parallelization、Evaluator-Optimizer 等确定性工作流模式
- [ ] 学会判断何时用确定性 Workflow、何时用自主 Agent（避免过度 Agent 化）
- [ ] 了解并上手 1 个 TS 编排框架（Vercel AI SDK Agent Loop / LangGraph.js / Mastra）
- [ ] 为 Agent 设计短期会话记忆 + 长期用户偏好存储

### Week 12：Human-in-the-Loop（人机协同）与执行轨迹 UI
- [ ] 设计高风险工具的审批机制（读操作自动执行，写操作/发请求前挂起等待用户确认）
- [ ] **周末实战**：完成 `stage3-dev-agent`（如 PR/代码审查或研发周报助手），前端实时渲染可折叠的思考步骤、工具入参/出参 Trace UI 与人工审批卡片

**阶段三验收标准**：
- 能独立编写 MCP Server，能实现带多步工具调用、人工确认审批与完整 Trace 展示的前后端 Agent 系统。

---

## 阶段四（第 13–16 周）：AI 工程化、评测（Evals）与生产上线

**阶段目标**：建立真正的 AI 工程化思维——用数据驱动优化，而非“凭感觉调 Prompt”。

### Week 13：Evals（自动化评测体系）
- [ ] 理解为什么 Eval 是 AI 应用迭代的核心（改一句 Prompt 可能修好 A 问题却搞坏 B 问题）
- [ ] 为阶段二或阶段三的项目构建 30 条覆盖正常、边界、对抗场景的 **Golden Dataset（黄金测试集）**
- [ ] 编写自动化评测脚本（或使用 Promptfoo）：结合确定性规则校验 + `LLM-as-a-Judge` 打分，量化对比不同 Prompt / 模型的效果

### Week 14：可观测性（Observability）与成本/延迟优化
- [ ] 接入开源可观测平台（如 **Langfuse**），追踪每一次 LLM/RAG/Tool 调用的输入输出、耗时分布与费用
- [ ] 实践模型分层路由（Router）：简单分类/总结走低价高速小模型，复杂推理走旗舰模型
- [ ] 落地 Prompt Caching 与并发请求优化，对比优化前后的 TTFT 与单次请求成本

### Week 15：安全护栏（Guardrails）与全栈生产化
- [ ] 了解常见 AI 应用安全风险：Prompt Injection（提示词注入）、越权工具调用、PII 敏感信息泄露
- [ ] 实现基础防护：输入长度与频率限流、系统指令与用户输入隔离、敏感操作白名单校验、模型超时降级兜底
- [ ] 选修扩展（二选一）：视觉多模态（截图分析 / UI Review）或实时语音交互（Realtime / Live API）

### Week 16：毕业作品集打磨、线上部署与复盘
- [ ] 将最满意的项目完善鉴权、部署上线（Vercel / Docker + 云服务器）
- [ ] 撰写高质量 `README.md`（架构图、核心技术难点、Eval 评测对比数据、Demo 录屏/GIF）
- [ ] 整理一份个人「AI 应用全栈核心问题笔记」（涵盖流式、RAG 调优、Agent 编排、Eval 实践），为职场晋升或求职做好准备

---

## 推荐学习资料（精选，不堆砌）

* **官方与工程必读**
  * Anthropic Engineering Blog：《Building Effective Agents》
  * Vercel AI SDK 官方文档：https://ai-sdk.dev/docs
  * Model Context Protocol (MCP) 官方文档：https://modelcontextprotocol.io
  * OpenAI Prompt Engineering & Evals Guide
* **工程工具栈参考**
  * 全栈框架：Next.js (App Router) + TypeScript + Tailwind CSS + Zod
  * AI SDK：原生 `fetch` / `openai` / `@google/genai` → `ai` (Vercel AI SDK)
  * 向量存储：PostgreSQL + `pgvector`
  * 评测与监控：Promptfoo、Langfuse

---

## 常见避坑清单

1. **不要一开始就学模型微调 / PyTorch**：业务中 90% 的需求用 Prompt + Structured Output + RAG + Agent + Eval 解决性价比最高。
2. **不要只看教程不写代码**：AI 领域体感极重要，同一个 RAG 分块参数，自己跑通并调试一次胜过看十篇文章。
3. **不要盲目追求最复杂的 Agent 框架**：先把原生的 `fetch` 流式、SQL 向量查询、while 循环 Tool Calling 写一遍，所有框架的本质都会瞬间透明。
