export const RATE_LIMIT_MESSAGE = "Rate limit hit — wait 30 seconds and retry.";

export async function parseAiErrorResponse(
  response: Response,
  fallbackMessage: string
): Promise<string> {
  if (response.status === 429) {
    return RATE_LIMIT_MESSAGE;
  }
  try {
    const data = (await response.json()) as { error?: string };
    const msg = typeof data?.error === "string" ? data.error.trim() : "";
    if (!msg) return fallbackMessage;
    const upper = msg.toUpperCase();
    if (
      upper.includes("429") ||
      upper.includes("RESOURCE_EXHAUSTED") ||
      upper.includes("RATE LIMIT") ||
      upper.includes("QUOTA")
    ) {
      return RATE_LIMIT_MESSAGE;
    }
    return msg;
  } catch {
    return fallbackMessage;
  }
}
