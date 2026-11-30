type DraftInput = { status: string; language: "English" | "Khmer" };

export async function draftCustomerUpdate(
  { status, language }: DraftInput,
  { key, model }: { key: string; model: string },
  send: typeof fetch = fetch,
) {
  try {
    const response = await send("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model, store: false, max_output_tokens: 260,
        instructions: "Write a short plain-text repair status update in the requested language. Use only the provided status, avoid names, and do not invent dates, costs, or actions. Output only the message.",
        input: JSON.stringify({ status, language }),
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const draft = await response.json() as { output?: { type: string; content?: { type: string; text?: string }[] }[] };
    const text = draft.output?.flatMap((item) => item.type === "message" ? item.content ?? [] : [])
      .filter((part) => part.type === "output_text").map((part) => part.text ?? "").join(" ").trim();
    return text && text.length <= 1000 ? text : null;
  } catch { return null; }
}
