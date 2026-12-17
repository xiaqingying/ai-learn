"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Brain,
  Code2,
  CornerDownLeft,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  Square,
  Trash2,
  User,
} from "lucide-react";
import { consumeSseStream } from "@/lib/sse";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import type {
  ChatConfig,
  ChatMessage,
  RawSseLogEntry,
  StreamMetrics,
} from "@/lib/types";

interface AiWorkbenchProps {
  initialMode: "live" | "mock";
  initialModel: string;
}

const SYSTEM_PRESETS = [
  {
    label: "前端架构师",
    prompt:
      "你是一位资深前端与 AI 全栈架构师。回答问题时直奔重点、结合 TypeScript/React 工程实践，适当给出简洁代码示例。",
  },
  {
    label: "代码审查专家",
    prompt:
      "你是一位严谨的 Code Reviewer。请从可读性、性能隐患、类型安全、边界条件四个维度给出可执行改进建议。",
  },
  {
    label: "严格 JSON 输出",
    prompt:
      '你只能输出合法的 JSON，不要包裹 Markdown 代码块，也不要输出任何解释文字。格式：{"summary": string, "steps": string[], "risk": "low"|"medium"|"high"}。',
  },
];

const STARTER_PROMPTS = [
  "用前端能秒懂的话解释一下 SSE、TTFT 和 Prefill / Decode",
  "为什么做 AI 聊天不能直接用浏览器原生的 EventSource？",
  "帮我拆解一个「前端实现流式 Markdown 渲染防闪烁」的技术方案",
];

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AiWorkbench({ initialMode, initialModel }: AiWorkbenchProps) {
  const [config, setConfig] = useState<ChatConfig>({
    systemPrompt: SYSTEM_PRESETS[0].prompt,
    temperature: 0.7,
    maxTokens: 4096,
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showInspector, setShowInspector] = useState(true);
  const [sseLogs, setSseLogs] = useState<RawSseLogEntry[]>([]);
  const [metrics, setMetrics] = useState<StreamMetrics>({
    mode: initialMode,
    model: initialModel,
    ttftMs: null,
    totalMs: null,
    charCount: 0,
    chunkCount: 0,
  });

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const stopGeneration = () => {
    abortRef.current?.abort();
  };

  const clearConversation = () => {
    stopGeneration();
    setMessages([]);
    setSseLogs([]);
    setErrorMessage(null);
    setMetrics((prev) => ({
      ...prev,
      ttftMs: null,
      totalMs: null,
      charCount: 0,
      chunkCount: 0,
      usage: undefined,
      finishReason: undefined,
      aborted: false,
    }));
  };

  const sendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || isStreaming) return;

    setErrorMessage(null);
    setInput("");

    const userMsg: ChatMessage = {
      id: createId(),
      role: "user",
      content: trimmed,
      createdAt: Date.now(),
    };
    const assistantId = createId();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      reasoning: "",
      createdAt: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setSseLogs([]);
    setIsStreaming(true);

    const startedAt = performance.now();
    let firstTokenAt: number | null = null;
    let charCount = 0;
    let chunkCount = 0;

    setMetrics({
      mode: initialMode,
      model: initialModel,
      ttftMs: null,
      totalMs: null,
      charCount: 0,
      chunkCount: 0,
      usage: undefined,
      finishReason: undefined,
      aborted: false,
    });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const payloadMessages = [
        ...(config.systemPrompt.trim()
          ? [{ role: "system" as const, content: config.systemPrompt.trim() }]
          : []),
        ...nextHistory.map(({ role, content }) => ({ role, content })),
      ];

      const response = await fetch("/api/chat-raw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: payloadMessages,
          temperature: config.temperature,
          maxTokens: config.maxTokens,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errJson = (await response.json().catch(() => null)) as {
          error?: string;
          details?: string;
        } | null;
        throw new Error(
          errJson?.details
            ? `${errJson.error}: ${errJson.details}`
            : errJson?.error || `请求失败（HTTP ${response.status}）`
        );
      }

      await consumeSseStream(response, (event) => {
        const elapsedMs = Math.round(performance.now() - startedAt);
        setSseLogs((prev) => [...prev.slice(-149), { id: createId(), elapsedMs, event }]);

        if (event.type === "meta") {
          setMetrics((prev) => ({ ...prev, mode: event.mode, model: event.model }));
        } else if (event.type === "reasoning") {
          if (firstTokenAt === null) {
            firstTokenAt = performance.now();
          }
          charCount += event.content.length;
          chunkCount += 1;
          const ttftMs = Math.round(firstTokenAt - startedAt);

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, reasoning: (msg.reasoning ?? "") + event.content }
                : msg
            )
          );
          setMetrics((prev) => ({
            ...prev,
            ttftMs,
            totalMs: Math.round(performance.now() - startedAt),
            charCount,
            chunkCount,
          }));
        } else if (event.type === "delta") {
          if (firstTokenAt === null) {
            firstTokenAt = performance.now();
          }
          charCount += event.content.length;
          chunkCount += 1;
          const ttftMs = Math.round(firstTokenAt - startedAt);

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantId
                ? { ...msg, content: msg.content + event.content }
                : msg
            )
          );
          setMetrics((prev) => ({
            ...prev,
            ttftMs,
            totalMs: Math.round(performance.now() - startedAt),
            charCount,
            chunkCount,
          }));
        } else if (event.type === "usage") {
          setMetrics((prev) => ({ ...prev, usage: event.usage }));
        } else if (event.type === "done") {
          setMetrics((prev) => ({ ...prev, finishReason: event.finishReason }));
        } else if (event.type === "error") {
          setErrorMessage(event.message);
        }
      });

      setMetrics((prev) => ({
        ...prev,
        totalMs: Math.round(performance.now() - startedAt),
      }));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setMetrics((prev) => ({
          ...prev,
          totalMs: Math.round(performance.now() - startedAt),
          aborted: true,
        }));
      } else {
        setErrorMessage(error instanceof Error ? error.message : "发生未知错误");
        // 若助手消息尚无内容与思考过程，移除空占位气泡
        setMessages((prev) =>
          prev.filter(
            (msg) => !(msg.id === assistantId && !msg.content && !msg.reasoning)
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const speedCharsPerSec =
    metrics.totalMs && metrics.ttftMs !== null && metrics.totalMs > metrics.ttftMs
      ? Math.round((metrics.charCount / (metrics.totalMs - metrics.ttftMs)) * 1000)
      : null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      {/* 顶部栏：标题 + 运行模式 + 实时性能指标 */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-900/70 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
              Stage 1 AI Workbench
            </h1>
            <p className="text-xs text-zinc-400">
              Week 1 · 原生 SSE 流式调试台（无第三方 AI SDK）
            </p>
          </div>
          <span
            className={`ml-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              metrics.mode === "live"
                ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                metrics.mode === "live" ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {metrics.mode === "live" ? `Live · ${metrics.model}` : "Mock 流式演示模式"}
          </span>
        </div>

        {/* 实时指标栏 */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <MetricBadge
            label="TTFT"
            value={metrics.ttftMs !== null ? `${metrics.ttftMs}ms` : "—"}
          />
          <MetricBadge
            label="总耗时"
            value={metrics.totalMs !== null ? `${metrics.totalMs}ms` : "—"}
          />
          <MetricBadge
            label="速度"
            value={speedCharsPerSec !== null ? `${speedCharsPerSec} 字/s` : "—"}
          />
          <MetricBadge
            label="Tokens"
            value={
              metrics.usage?.totalTokens
                ? `${metrics.usage.promptTokens ?? "?"}+${metrics.usage.completionTokens ?? "?"}=${metrics.usage.totalTokens}`
                : "—"
            }
          />
          <button
            type="button"
            onClick={() => setShowInspector((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
            title="切换 SSE 原始事件面板"
          >
            {showInspector ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            SSE 检视器
          </button>
        </div>
      </header>

      {/* 主体三栏：左侧参数栏 + 中间对话区 + 右侧 SSE 检视器 */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* 左侧参数控制面板 */}
        <aside className="hidden w-72 shrink-0 flex-col gap-5 overflow-y-auto border-r border-zinc-800/80 bg-zinc-900/30 p-4 md:flex">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-300">
                System Prompt
              </label>
              <span className="text-[11px] text-zinc-500">
                {config.systemPrompt.length} 字
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SYSTEM_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, systemPrompt: preset.prompt }))
                  }
                  className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <textarea
              value={config.systemPrompt}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, systemPrompt: e.target.value }))
              }
              rows={5}
              className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs leading-relaxed text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
              placeholder="输入系统提示词，定义模型角色与输出规范..."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-zinc-300">Temperature</label>
              <span className="font-mono text-emerald-400">
                {config.temperature.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.1}
              value={config.temperature}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  temperature: Number(e.target.value),
                }))
              }
              className="w-full accent-emerald-500"
            />
            <p className="text-[11px] leading-relaxed text-zinc-500">
              低值（0–0.3）更稳定严谨，适合代码与结构化 JSON；高值（0.7–1.2）更有发散性。
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-zinc-300">Max Tokens</label>
              <span className="font-mono text-zinc-300">{config.maxTokens}</span>
            </div>
            <select
              value={config.maxTokens}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxTokens: Number(e.target.value),
                }))
              }
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value={256}>256（简短回复）</option>
              <option value={512}>512（中等回复）</option>
              <option value={1024}>1024（常规回复）</option>
              <option value={2048}>2048（长文分析）</option>
              <option value={4096}>4096（推荐 · 兼容思考模型）</option>
              <option value={8192}>8192（深度推理长输出）</option>
            </select>
          </div>

          <div className="mt-auto space-y-2 border-t border-zinc-800/80 pt-4">
            <button
              type="button"
              onClick={clearConversation}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-500/40 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              清空对话与日志
            </button>
            <p className="text-[11px] leading-relaxed text-zinc-500">
              提示：当前上下文共 <strong className="text-zinc-300">{messages.length}</strong>{" "}
              条消息，每次发送都会将历史一并传给模型。
            </p>
          </div>
        </aside>

        {/* 中间聊天流区域 */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex max-w-2xl flex-col items-center justify-center pt-12 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20">
                  <Activity className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold text-zinc-100">
                  准备开始你的 Week 1 流式实验
                </h2>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-400">
                  发送任意问题，观察顶部 TTFT 首字延迟、生成速度与右侧 SSE
                  原始帧流转。生成中途可随时点击「停止生成」测试{" "}
                  <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-emerald-300">
                    AbortController
                  </code>{" "}
                  级联取消。
                </p>
                <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-1">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 px-4 py-3 text-left text-sm text-zinc-300 transition hover:border-emerald-500/50 hover:bg-zinc-900 hover:text-zinc-100"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-5">
                {messages.map((msg, idx) => {
                  const isLastAssistant =
                    msg.role === "assistant" && idx === messages.length - 1;
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-3 ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      {msg.role === "assistant" && (
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words ${
                          msg.role === "user"
                            ? "whitespace-pre-wrap bg-emerald-600/20 text-zinc-100 ring-1 ring-emerald-500/30"
                            : "bg-zinc-900/80 text-zinc-200 ring-1 ring-zinc-800"
                        }`}
                      >
                        {msg.role === "assistant" && msg.reasoning && (
                          <details
                            open={isLastAssistant && isStreaming && !msg.content}
                            className="mb-3 rounded-xl border border-violet-500/25 bg-violet-950/20 px-3 py-2 text-xs text-violet-200/90"
                          >
                            <summary className="flex cursor-pointer select-none items-center gap-1.5 font-medium text-violet-300">
                              <Brain className="h-3.5 w-3.5" />
                              思考过程（{msg.reasoning.length} 字）
                            </summary>
                            <div className="mt-2 border-t border-violet-500/15 pt-2 text-violet-200/80">
                              <MarkdownRenderer content={msg.reasoning} compact />
                            </div>
                          </details>
                        )}
                        {msg.role === "user" ? (
                          msg.content
                        ) : msg.content ? (
                          <MarkdownRenderer content={msg.content} />
                        ) : msg.reasoning ? (
                          isLastAssistant && isStreaming ? (
                            <span className="text-xs text-zinc-400">
                              思考中，即将输出最终回答...
                            </span>
                          ) : null
                        ) : (
                          <span className="text-zinc-500">正在等待首字返回（Prefill）...</span>
                        )}
                        {isLastAssistant && isStreaming && (
                          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400/90">
                            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                            正在流式生成...
                          </div>
                        )}
                        {isLastAssistant && !isStreaming && metrics.aborted && (
                          <div className="mt-2 text-xs text-amber-400">
                            [已由用户主动中断生成]
                          </div>
                        )}
                        {isLastAssistant &&
                          !isStreaming &&
                          metrics.finishReason === "length" && (
                            <div className="mt-2 text-xs text-amber-400">
                              [输出达到 Max Tokens（{config.maxTokens}）上限被截断，可在左侧调大 Max Tokens]
                            </div>
                          )}
                      </div>
                      {msg.role === "user" && (
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="mx-auto mb-2 w-full max-w-3xl px-4">
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                错误：{errorMessage}
              </div>
            </div>
          )}

          {/* 底部输入栏 */}
          <div className="shrink-0 border-t border-zinc-800/80 bg-zinc-900/40 p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="mx-auto flex max-w-3xl items-end gap-2.5"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                rows={2}
                placeholder="输入你的问题（Enter 发送，Shift + Enter 换行）..."
                className="flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-red-500/20 px-4 text-sm font-medium text-red-300 ring-1 ring-red-500/40 transition hover:bg-red-500/30"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  停止
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CornerDownLeft className="h-4 w-4" />
                  发送
                </button>
              )}
            </form>
          </div>
        </main>

        {/* 右侧 SSE 原始事件检视器 */}
        {showInspector && (
          <aside className="hidden w-80 shrink-0 flex-col border-l border-zinc-800/80 bg-zinc-950 lg:flex">
            <div className="flex items-center justify-between border-b border-zinc-800/80 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <Code2 className="h-3.5 w-3.5 text-emerald-400" />
                SSE 原始事件流（最近 150 条）
              </div>
              <span className="font-mono text-[11px] text-zinc-500">
                {sseLogs.length} 帧
              </span>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-3 font-mono text-[11px]">
              {sseLogs.length === 0 ? (
                <p className="py-8 text-center text-zinc-600">
                  发送一条消息后，这里会实时打印每一个 SSE data 帧与耗时。
                </p>
              ) : (
                sseLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-md border border-zinc-800/80 bg-zinc-900/60 p-2"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          entry.event.type === "delta"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : entry.event.type === "reasoning"
                            ? "bg-violet-500/15 text-violet-300"
                            : entry.event.type === "error"
                            ? "bg-red-500/15 text-red-300"
                            : "bg-sky-500/15 text-sky-300"
                        }`}
                      >
                        {entry.event.type}
                      </span>
                      <span className="text-zinc-500">+{entry.elapsedMs}ms</span>
                    </div>
                    <div className="break-all text-zinc-300">
                      {JSON.stringify(entry.event)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function MetricBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950/80 px-2.5 py-1">
      <span className="text-zinc-500">{label}</span>
      <span className="font-mono font-medium text-zinc-200">{value}</span>
    </div>
  );
}
