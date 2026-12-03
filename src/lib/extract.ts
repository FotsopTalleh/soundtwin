import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { STAR_SIGNS, LISTEN_TIMES } from "./constants";

export const ExtractionSchema = z.object({
  twin: z.object({
    city: z.string().nullable().describe("City from 'Your audio twin is close to <City, Country>'"),
    country: z.string().nullable().describe("Country from the same line, e.g. 'USA'"),
    age: z.number().int().nullable(),
    starSign: z.enum(STAR_SIGNS).nullable(),
    usuallyListens: z.enum(LISTEN_TIMES).nullable(),
    joinedMonth: z.string().nullable().describe("'Joined Spotify' as YYYY-MM, e.g. 'May 2015' -> '2015-05'"),
  }),
  connection: z.object({
    artistFrom: z.string().nullable().describe("First artist in 'You two hop from X to Y'"),
    artistTo: z.string().nullable().describe("Second artist in 'You two hop from X to Y'"),
    sharedTopArtists: z.number().int().nullable().describe("N in 'N of your top artists are the same'"),
    song: z.string().nullable().describe("Song title in 'you each played <Song> by <Artist>'"),
    songArtist: z.string().nullable(),
    playCount: z.number().int().nullable().describe("N in 'more than N times'"),
  }),
  notes: z.string().nullable().describe("Anything unreadable or ambiguous, else null"),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

const PROMPT = `These are screenshots of a music-streaming "audio twin" story. One shows the twin's details
(location, age, star sign, usual listening time, join date). Another shows "How you're connected"
(two artists the users hop between, the number of shared top artists, a song both played and how many times).

Extract exactly what the screenshots say. Use null for any field that is not visible.
Do not guess or infer values that aren't printed. Keep artist and song names spelled as shown.`;

type ImageInput = { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };

export class ExtractUnavailableError extends Error {}

/** Which reader to use: Claude when a key is set (unless EXTRACT_PROVIDER=ocr), otherwise the local OCR service. */
export function extractProvider(): "claude" | "ocr" {
  const forced = process.env.EXTRACT_PROVIDER;
  if (forced === "ocr" || forced === "claude") return forced;
  return process.env.ANTHROPIC_API_KEY ? "claude" : "ocr";
}

export async function extractTwinInfo(images: ImageInput[]): Promise<Extraction> {
  return extractProvider() === "ocr" ? extractWithOcr(images) : extractWithClaude(images);
}

/** Local Python service (ocr/server.py): PP-OCRv5 mobile via RapidOCR + rule-based parsing. */
async function extractWithOcr(images: ImageInput[]): Promise<Extraction> {
  const base = (process.env.OCR_URL ?? "http://127.0.0.1:8001").replace(/\/+$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}/extract`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: images.map((i) => i.data) }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new ExtractUnavailableError("The screenshot reader isn't running. Fill in the fields manually.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? "Couldn't read the screenshots. Please fill in the fields manually.");
  const parsed = ExtractionSchema.safeParse(body);
  if (!parsed.success) throw new Error("Couldn't read the screenshots. Please fill in the fields manually.");
  return parsed.data;
}

async function extractWithClaude(images: ImageInput[]): Promise<Extraction> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ExtractionSchema) },
    messages: [
      {
        role: "user",
        content: [
          ...images.map((img) => ({
            type: "image" as const,
            source: { type: "base64" as const, media_type: img.mediaType, data: img.data },
          })),
          { type: "text" as const, text: PROMPT },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("The screenshots could not be processed.");
  if (!response.parsed_output) throw new Error("Couldn't read the screenshots. Please fill in the fields manually.");
  return response.parsed_output;
}
