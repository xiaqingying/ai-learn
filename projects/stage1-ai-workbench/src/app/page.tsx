import { AiWorkbench } from "@/components/AiWorkbench";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const hasApiKey = Boolean(process.env.AI_API_KEY?.trim()) && process.env.AI_MOCK !== "true";
  const configuredModel = hasApiKey
    ? process.env.AI_MODEL?.trim() || "gpt-4o-mini"
    : "mock-sse-simulator";

  return (
    <AiWorkbench
      initialMode={hasApiKey ? "live" : "mock"}
      initialModel={configuredModel}
    />
  );
}
