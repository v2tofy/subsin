import { NextResponse } from "next/server";
import { buildSrt, chunkCues, parseSrt } from "@/lib/srt";
import { supabase } from "@/lib/supabase";

export const maxDuration = 60;

const MAX_SRT_BYTES = 1_000_000;
const MAX_CUES = 3_000;

const SYSTEM_PROMPT = `You are a professional movie and video subtitle translator.
Translate the given English subtitle lines into Natural Spoken Sinhala (ස්වභාවික කථන සිංහල) suitable for movies and videos—do not translate word-for-word.
Preserve line breaks within a subtitle cue where natural.

Return STRICT JSON only in this exact shape:
{
  "translations": [
    { "id": 1, "text": "Sinhala translation here" }
  ]
}
Every input "id" must appear once in "translations" with its Sinhala translation.`;

interface DeepSeekResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    cost?: number;
  };
}

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    return NextResponse.json(
      { error: "Authentication required. Please sign in to translate." },
      { status: 401 }
    );
  }

  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData?.user) {
    return NextResponse.json(
      { error: "Invalid or expired session. Please sign in again." },
      { status: 401 }
    );
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing OPENROUTER_API_KEY environment variable on server." },
      { status: 500 }
    );
  }

  let srtText: string | undefined;
  try {
    const body = (await request.json()) as { srtText?: string };
    srtText = body?.srtText;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!srtText || typeof srtText !== "string") {
    return NextResponse.json(
      { error: "Invalid or missing srtText." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(srtText, "utf8") > MAX_SRT_BYTES) {
    return NextResponse.json(
      { error: "SRT file exceeds the 1 MB maximum size limit." },
      { status: 413 }
    );
  }

  const cues = parseSrt(srtText);
  if (cues.length === 0) {
    return NextResponse.json(
      { error: "No valid subtitle cues found in .srt file." },
      { status: 400 }
    );
  }

  if (cues.length > MAX_CUES) {
    return NextResponse.json(
      { error: `SRT file exceeds the ${MAX_CUES} subtitle cue limit.` },
      { status: 413 }
    );
  }

  const model = process.env.OPENROUTER_MODEL || "deepseek/deepseek-v4.1-flash";
  const batches = chunkCues(cues, 40);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      };

      try {
        send({
          type: "parsed",
          cueCount: cues.length,
          totalBatches: batches.length,
        });

        const translationMap = new Map<number, string>();
        let promptTokens = 0;
        let completionTokens = 0;
        let totalTokens = 0;
        let totalCost = 0;
        let resolvedModel = model;

        for (let i = 0; i < batches.length; i++) {
          const batch = batches[i];
          send({
            type: "batch",
            currentBatch: i + 1,
            totalBatches: batches.length,
          });

          const payload = batch.map((c) => ({ id: c.id, text: c.text }));
          const allowedIds = new Set(batch.map((c) => c.id));
          const res = await fetch(
            "https://openrouter.ai/api/v1/chat/completions",
            {
              method: "POST",
              signal: AbortSignal.timeout(25_000),
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify({
                model,
                response_format: { type: "json_object" },
                usage: { include: true },
                messages: [
                  { role: "system", content: SYSTEM_PROMPT },
                  { role: "user", content: JSON.stringify(payload) },
                ],
                temperature: 0.3,
              }),
            }
          );

          if (!res.ok) {
            await res.text().catch(() => "");
            send({
              type: "error",
              error: `Translation provider error (${res.status}). Please try again.`,
            });
            return;
          }

          const data = (await res.json()) as DeepSeekResponse;
          if (data.model) resolvedModel = data.model;

          const batchPrompt = data.usage?.prompt_tokens ?? 0;
          const batchCompletion = data.usage?.completion_tokens ?? 0;
          const batchTotal =
            data.usage?.total_tokens ?? batchPrompt + batchCompletion;

          promptTokens += batchPrompt;
          completionTokens += batchCompletion;
          totalTokens += batchTotal;
          totalCost += Number(data.usage?.cost ?? 0);

          const content = data.choices?.[0]?.message?.content;
          if (!content) continue;

          const cleanedContent = content
            .trim()
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/i, "");

          let parsed: { translations?: Array<{ id: number; text: string }> };
          try {
            parsed = JSON.parse(cleanedContent) as {
              translations?: Array<{ id: number; text: string }>;
            };
          } catch {
            const jsonMatch = cleanedContent.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
              throw new Error(
                `Model returned invalid JSON for batch ${i + 1}.`
              );
            }
            parsed = JSON.parse(jsonMatch[0]) as {
              translations?: Array<{ id: number; text: string }>;
            };
          }

          if (Array.isArray(parsed.translations)) {
            for (const item of parsed.translations) {
              if (
                typeof item.id === "number" &&
                allowedIds.has(item.id) &&
                typeof item.text === "string"
              ) {
                translationMap.set(item.id, item.text);
              }
            }
          }
        }

        const translatedSrt = buildSrt(cues, translationMap);

        send({
          type: "done",
          srt: translatedSrt,
          usage: {
            model: resolvedModel,
            promptTokens,
            completionTokens,
            totalTokens,
            cost: totalCost,
          },
        });
      } catch (err) {
        send({
          type: "error",
          error:
            err instanceof Error
              ? err.message
              : "Unexpected error during translation.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    },
  });
}
