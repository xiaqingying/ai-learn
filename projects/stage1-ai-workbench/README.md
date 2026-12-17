# Stage 1 AI Workbench（阶段一实战项目）

配合 [16 周 AI 应用全栈学习计划](../../AI_LEARNING_PLAN.md) 与 [Week 1 每日学习指南](../../week-01/DAILY_GUIDE.md) 打造的 TypeScript 全栈学习脚手架。

## 快速开始

```bash
pnpm install
pnpm dev
```

打开 http://localhost:3000 即可体验。

- **零配置体验**：未配置 `AI_API_KEY` 时会自动启用 **Mock 流式演示模式**，完整模拟首字延迟（TTFT）、逐块 SSE 推送与中断行为。
- **接入真实模型**：复制 `.env.example` 为 `.env.local`，填入任意 OpenAI 兼容端点（DeepSeek、通义千问、OpenRouter、Gemini、OpenAI 或本地 Ollama），重启 `pnpm dev` 即可切换。

## 关键文件导览（Week 1 必读）

- `src/app/api/chat-raw/route.ts`：不借助任何第三方 AI SDK，用原生 `fetch` + `ReadableStream` 实现 SSE 流式转发、半包缓冲与级联取消。
- `src/lib/sse.ts`：浏览器端流式消费与 SSE 帧解析器。
- `src/components/AiWorkbench.tsx`：AI 调试工作台 UI（含参数面板、TTFT/速度指标、AbortController 中断与 SSE 原始事件检视器）。

## 后续演进路线

- **Week 1**：吃透原生 SSE 流式链路，完成重试、导出与 Token 统计扩展
- **Week 2**：新增 Zod Structured Outputs 路由，渲染结构化需求/方案分析卡片
- **Week 3**：引入 Vercel AI SDK，体验 Generative UI（动态图表/表单组件渲染）
- **Week 4**：多模型对比、上下文滑动窗口与本地持久化
