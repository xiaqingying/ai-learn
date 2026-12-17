import { z } from "zod";
import type { ServerStreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string(),
      })
    )
    .min(1),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().int().min(64).max(32768).default(2048),
});

function formatSse(event: ServerStreamEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

function buildMockReply(userPrompt: string): string {
  const preview = userPrompt.slice(0, 60).replace(/\s+/g, " ");
  return [
    `你好！当前运行在 **Mock 流式演示模式**（未配置 \`AI_API_KEY\` 或开启了 \`AI_MOCK=true\`）。`,
    "",
    `你刚才问的是：「${preview}${userPrompt.length > 60 ? "..." : ""}」`,
    "",
    "### Week 1 你正在亲眼见证的 3 个关键机制：",
    "1. **TTFT（首字延迟）**：你可以看到右上角指标记录了从发出 POST 请求到收到第一个 `delta` 事件的毫秒数。",
    "2. **SSE 逐块推送**：点开右侧「SSE 原始事件」面板，可以看到服务端通过 `ReadableStream` 逐帧推送 `meta` → `delta` → `usage` → `done`。",
    "3. **级联中断（AbortController）**：现在点击底部的「停止生成」，浏览器会中断连接，服务端也会通过 `request.signal` 立即停止后续推送。",
    "",
    "### 下一步接入真实模型：",
    "将项目根目录下的 `.env.example` 复制为 `.env.local`，填入 DeepSeek / 通义千问 / OpenRouter / Gemini / OpenAI 任意一家的 Key 与 Base URL，重启 `pnpm dev` 即可无缝切换为真实模型！",
  ].join("\n");
}

function createMockStream(userPrompt: string, signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  const fullText = buildMockReply(userPrompt);
  // 模拟真实大模型按 2~5 个字符为一小块推送
  const chunks = fullText.match(/[\s\S]{1,4}/g) ?? [fullText];

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ServerStreamEvent) => {
        controller.enqueue(encoder.encode(formatSse(event)));
      };

      try {
        send({ type: "meta", mode: "mock", model: "mock-sse-simulator" });
        // 模拟真实大模型的 Prefill 首字延迟
        await sleep(320, signal);

        for (const piece of chunks) {
          if (signal.aborted) break;
          send({ type: "delta", content: piece });
          await sleep(24, signal);
        }

        if (!signal.aborted) {
          send({
            type: "usage",
            usage: {
              promptTokens: Math.max(12, Math.ceil(userPrompt.length * 1.4)),
              completionTokens: Math.ceil(fullText.length * 1.2),
              totalTokens:
                Math.max(12, Math.ceil(userPrompt.length * 1.4)) +
                Math.ceil(fullText.length * 1.2),
            },
          });
          send({ type: "done", finishReason: "stop" });
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          send({
            type: "error",
            message: error instanceof Error ? error.message : "Mock 流式模拟异常",
          });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

/**
 * 原生 SSE 流式聊天端点（无第三方 AI SDK 封装）
 *
 * 链路：浏览器 POST /api/chat-raw -> 本路由 -> 上游 OpenAI 兼容 /chat/completions -> SSE 透传回浏览器
 */
export async function POST(request: Request) {
  let parsedBody: z.infer<typeof RequestSchema>;
  try {
    const json = await request.json();
    parsedBody = RequestSchema.parse(json);
  } catch (error) {
    return Response.json(
      {
        error: "请求参数校验失败",
        details: error instanceof z.ZodError ? error.flatten() : undefined,
      },
      { status: 400 }
    );
  }

  const apiKey = process.env.AI_API_KEY?.trim();
  const useMock = process.env.AI_MOCK === "true" || !apiKey;

  if (useMock) {
    const lastUserMessage =
      [...parsedBody.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    return createMockStream(lastUserMessage, request.signal);
  }

  const baseUrl = (process.env.AI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(
    /\/+$/,
    ""
  );
  const model = process.env.AI_MODEL?.trim() || "gpt-4o-mini";

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: parsedBody.messages,
        temperature: parsedBody.temperature,
        max_tokens: parsedBody.maxTokens,
        stream: true,
        // 请求在最后一个 chunk 返回精确 Token 用量（大多数 OpenAI 兼容厂商均已支持）
        stream_options: { include_usage: true },
      }),
      // 关键：把客户端断连信号级联透传给上游请求，用户点“停止”时立刻省钱止损
      signal: request.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    return Response.json(
      {
        error: `无法连接上游模型服务 (${baseUrl})：${
          error instanceof Error ? error.message : "未知网络错误"
        }`,
      },
      { status: 502 }
    );
  }

  if (!upstreamResponse.ok || !upstreamResponse.body) {
    const errorText = await upstreamResponse.text().catch(() => "");
    return Response.json(
      {
        error: `上游模型返回错误 (${upstreamResponse.status})`,
        details: errorText.slice(0, 400),
      },
      { status: upstreamResponse.status || 502 }
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8");
  const upstreamReader = upstreamResponse.body.getReader();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ServerStreamEvent) => {
        controller.enqueue(encoder.encode(formatSse(event)));
      };

      let buffer = "";
      let finishReason: string | undefined;

      const flushLines = () => {
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || !line.startsWith("data:")) continue;

          const data = line.slice(5).trim();
          if (data === "[DONE]") continue;

          try {
            const parsed = JSON.parse(data) as {
              choices?: Array<{
                delta?: {
                  content?: string | null;
                  reasoning_content?: string | null;
                  reasoning?: string | null;
                };
                finish_reason?: string | null;
              }>;
              usage?: {
                prompt_tokens?: number;
                completion_tokens?: number;
                total_tokens?: number;
              };
            };

            const choice = parsed.choices?.[0];
            const reasoningChunk =
              choice?.delta?.reasoning_content ?? choice?.delta?.reasoning;
            if (reasoningChunk) {
              send({ type: "reasoning", content: reasoningChunk });
            }
            if (choice?.delta?.content) {
              send({ type: "delta", content: choice.delta.content });
            }
            if (choice?.finish_reason) {
              finishReason = choice.finish_reason;
            }
            if (parsed.usage) {
              send({
                type: "usage",
                usage: {
                  promptTokens: parsed.usage.prompt_tokens,
                  completionTokens: parsed.usage.completion_tokens,
                  totalTokens: parsed.usage.total_tokens,
                },
              });
            }
          } catch {
            // 忽略上游偶发的非 JSON 注释行
          }
        }
      };

      try {
        send({ type: "meta", mode: "live", model });

        while (true) {
          const { value, done } = await upstreamReader.read();
          if (done) {
            buffer += decoder.decode();
            if (buffer) {
              buffer += "\n";
              flushLines();
            }
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          flushLines();
        }

        send({ type: "done", finishReason });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          send({
            type: "error",
            message: error instanceof Error ? error.message : "流式读取中断",
          });
        }
      } finally {
        upstreamReader.releaseLock();
        controller.close();
      }
    },
    async cancel() {
      await upstreamReader.cancel().catch(() => undefined);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
