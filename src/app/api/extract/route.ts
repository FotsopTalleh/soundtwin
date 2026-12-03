import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getUser } from "@/lib/auth";
import { extractTwinInfo, ExtractUnavailableError } from "@/lib/extract";
import { hit, tooMany } from "@/lib/ratelimit";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type Allowed = (typeof ALLOWED)[number];
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Each extraction is a paid API call: cap per user and across the whole app.
  for (const [name, subject] of [["extractPerUserHour", user.id], ["extractPerUserDay", user.id]] as const) {
    const r = hit(name, subject);
    if (!r.ok) return tooMany(r.retryAfterSec, "You've used screenshot reading a lot. Fill in the fields manually, or try again later.");
  }
  const global = hit("extractGlobalDay", "all");
  if (!global.ok) return tooMany(global.retryAfterSec, "Screenshot reading is busy today. Please fill in the fields manually.");

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload 1 to 3 screenshots" }, { status: 400 });
  const files = form.getAll("images").filter((f): f is File => f instanceof File);
  if (!files.length || files.length > 3) {
    return NextResponse.json({ error: "Upload 1 to 3 screenshots" }, { status: 400 });
  }
  const images = [];
  for (const f of files) {
    if (!ALLOWED.includes(f.type as Allowed)) {
      return NextResponse.json({ error: `${f.name}: use JPG, PNG or WebP` }, { status: 400 });
    }
    if (f.size > MAX_BYTES) return NextResponse.json({ error: `${f.name} is larger than 5 MB` }, { status: 400 });
    images.push({ data: Buffer.from(await f.arrayBuffer()).toString("base64"), mediaType: f.type as Allowed });
  }

  try {
    const result = await extractTwinInfo(images);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ExtractUnavailableError) {
      console.error("[extract] OCR service unreachable. Start it with: npm run ocr");
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const noCredentials = err instanceof Error && /authentication method/i.test(err.message);
    if (err instanceof Anthropic.AuthenticationError || noCredentials) {
      return NextResponse.json(
        { error: "Screenshot reading isn't configured (missing ANTHROPIC_API_KEY). Fill in the fields manually." },
        { status: 503 },
      );
    }
    if (err instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
    }
    console.error("extract failed", err);
    const msg = err instanceof Error ? err.message : "Extraction failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
