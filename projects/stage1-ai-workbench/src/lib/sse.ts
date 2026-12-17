import type { ServerStreamEvent } from "./types";

/**
 * 浏览器端 SSE 流式读取器（配合 fetch POST 使用）
 *
 * 为什么不用浏览器原生的 EventSource？
 * 1. EventSource 只支持 GET 请求，无法携带较长的 messages 请求体
 * 2. EventSource 难以自定义 Authorization 等请求头
 *
 * 关键点：
 * - 网络传输的 Uint8Array chunk 不会按 "\n\n" 对齐，必须使用 buffer 处理粘包/半包
 * - TextDecoder.decode(value, { stream: true }) 确保 UTF-8 多字节中文字符在 chunk 边界不被拆坏
 */
export async function consumeSseStream(
  response: Response,
  onEvent: (event: ServerStreamEvent) => void
): Promise<void> {
  if (!response.body) {
    throw new Error("响应体为空，无法建立流式读取");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const processBuffer = () => {
    // 兼容 \r\n\r\n 与 \n\n 两种 SSE 事件分隔符
    const blocks = buffer.split(/\r?\n\r?\n/);
    // 最后一段可能是不完整的半包，留到下一次 chunk 拼接
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      const dataLines = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart());

      if (dataLines.length === 0) continue;

      const payload = dataLines.join("\n").trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const parsed = JSON.parse(payload) as ServerStreamEvent;
        onEvent(parsed);
      } catch {
        // 忽略非 JSON 心跳或注释帧
      }
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        // 刷出解码器内部残留字节
        buffer += decoder.decode();
        if (buffer.trim()) {
          buffer += "\n\n";
          processBuffer();
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      processBuffer();
    }
  } finally {
    reader.releaseLock();
  }
}
