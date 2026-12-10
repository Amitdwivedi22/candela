import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export type GeminiChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type GeminiRequestOptions = {
  signal?: AbortSignal;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  stop?: string[];
};

let client: GoogleGenAI | undefined;

async function createChatCompletion(messages: GeminiChatMessage[], options: GeminiRequestOptions = {}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  client ??= new GoogleGenAI({ apiKey });
  const response = await client.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash",
    contents: messages.filter(message => message.role !== "system").map(message => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    })),
    config: {
      systemInstruction: messages.find(message => message.role === "system")?.content,
      temperature: options.temperature,
      topP: options.top_p,
      maxOutputTokens: options.max_tokens,
      stopSequences: options.stop,
      abortSignal: options.signal,
      httpOptions: { timeout: 20000 },
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    },
  });
  const text = response.text?.trim();
  if (!text) throw new Error("Gemini returned an empty response.");
  return text;
}

export async function generateBrief(
  systemPrompt: string,
  userPrompt: string,
  options: Pick<GeminiRequestOptions, "signal"> = {}
): Promise<string> {
  return createChatCompletion(
    [
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: userPrompt,
      },
    ],
    {
      signal: options.signal,
      temperature: 0.2,
      max_tokens: 3000,
      top_p: 0.85,
      stop: [
        "Human:",
        "User:",
        "Good luck",
        "Feel free",
      ],
    }
  );
}

export async function refineBrief(
  systemPrompt: string,
  userPrompt: string,
  previousBrief: string,
  pushbackText: string,
  options: Pick<GeminiRequestOptions, "signal"> = {}
): Promise<string> {
  return createChatCompletion(
    [
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: userPrompt,
      },
      {
        role: "assistant",
        content: previousBrief,
      },
      {
        role: "user",
        content: `I reviewed this brief. Here is my feedback: ${pushbackText}

Rewrite the brief fixing exactly what I complained about.
Keep what worked. Change what did not.
The revised brief must be substantively different in the area I flagged —
not a rewording. Follow the same 4-section format exactly.`,
      },
    ],
    {
      signal: options.signal,
      temperature: 0.3,
      max_tokens: 3000,
      top_p: 0.85,
    }
  );
}

export async function geminiChat(
  messages: GeminiChatMessage[],
  signal?: AbortSignal
) {
  return createChatCompletion(messages, {
    signal,
    temperature: 0.35,
    max_tokens: 900,
    top_p: 0.9,
  });
}
