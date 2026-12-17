export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  reasoning?: string;
  createdAt: number;
}

export interface ChatConfig {
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
}

export interface TokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface StreamMetrics {
  mode: "live" | "mock";
  model: string;
  ttftMs: number | null;
  totalMs: number | null;
  charCount: number;
  chunkCount: number;
  usage?: TokenUsage;
  finishReason?: string;
  aborted?: boolean;
}

export type ServerStreamEvent =
  | {
      type: "meta";
      mode: "live" | "mock";
      model: string;
    }
  | {
      type: "reasoning";
      content: string;
    }
  | {
      type: "delta";
      content: string;
    }
  | {
      type: "usage";
      usage: TokenUsage;
    }
  | {
      type: "done";
      finishReason?: string;
    }
  | {
      type: "error";
      message: string;
    };

export interface RawSseLogEntry {
  id: string;
  elapsedMs: number;
  event: ServerStreamEvent;
}
