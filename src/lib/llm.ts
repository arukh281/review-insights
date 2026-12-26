const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** Reads reviews and writes wording. It never sets a score. */
export const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";

export function llmConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

export async function askLlm(
  prompt: string,
  options: { system?: string; temperature?: number; maxTokens?: number; timeoutMs?: number } = {}
): Promise<string> {
  if (!llmConfigured()) throw new Error("OPENROUTER_API_KEY is not set");
  const body = JSON.stringify({
    model: process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL,
    messages: [
      ...(options.system ? [{ role: "system", content: options.system }] : []),
      { role: "user", content: prompt },
    ],
    temperature: options.temperature ?? 0.3,
    max_tokens: options.maxTokens ?? 1500,
  });

  let lastError = new Error("AI request failed");
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 800 * attempt));
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body,
        signal: AbortSignal.timeout(options.timeoutMs ?? 45_000),
      });
      if (!res.ok) {
        lastError = new Error(`AI request failed (${res.status})`);
        if (res.status !== 429 && res.status < 500) throw lastError;
        continue;
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
      lastError = new Error("AI returned nothing");
    } catch (err) {
      lastError = err instanceof Error ? err : lastError;
      if (/\(4(?!29)\d\d\)/.test(lastError.message)) throw lastError;
    }
  }
  throw lastError;
}

/** Parse JSON from model output; tolerates code fences and text around it. */
export function parseJsonFromLlm(raw: string): unknown {
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const inner = (fence ? fence[1] : raw).trim();
  const start = inner.search(/[[{]/);
  const end = Math.max(inner.lastIndexOf("]"), inner.lastIndexOf("}"));
  return JSON.parse(start >= 0 && end > start ? inner.slice(start, end + 1) : inner);
}
