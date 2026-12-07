export interface SrtCue {
  id: number;
  index: string;
  timecode: string;
  text: string;
}

/**
 * Parses raw SRT content into structured cues without altering timestamps.
 */
export function parseSrt(raw: string): SrtCue[] {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: SrtCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines.length < 2) continue;

    // Locate the timecode line (e.g. 00:00:01,000 --> 00:00:04,000)
    const timecodeIdx = lines.findIndex((line) => line.includes("-->"));
    if (timecodeIdx === -1) continue;

    const index =
      timecodeIdx > 0 ? lines[timecodeIdx - 1].trim() : String(cues.length + 1);
    const timecode = lines[timecodeIdx].trim();
    const text = lines
      .slice(timecodeIdx + 1)
      .join("\n")
      .trim();

    cues.push({
      id: cues.length + 1,
      index,
      timecode,
      text,
    });
  }

  return cues;
}

/**
 * Splits cues into batches of `batchSize` (default 40, within 30-50 range)
 * so the model retains conversational context.
 */
export function chunkCues<T>(items: T[], batchSize = 40): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  return batches;
}

const START_WATERMARK_TEXT =
  "SubSin වෙබ් අඩවියෙන් සිංහල උපසිරැසි පරිවර්තනය කරන ලදී";

function parseStartTimeMs(timecode: string): number | null {
  const match = timecode.match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
  if (!match) return null;
  const [, hh, mm, ss, ms] = match;
  return (
    Number(hh) * 3_600_000 +
    Number(mm) * 60_000 +
    Number(ss) * 1_000 +
    Number(ms)
  );
}

function formatSrtTimeMs(totalMs: number): string {
  const clamped = Math.max(0, Math.floor(totalMs));
  const hh = String(Math.floor(clamped / 3_600_000)).padStart(2, "0");
  const mm = String(Math.floor((clamped % 3_600_000) / 60_000)).padStart(
    2,
    "0"
  );
  const ss = String(Math.floor((clamped % 60_000) / 1_000)).padStart(2, "0");
  const ms = String(clamped % 1_000).padStart(3, "0");
  return `${hh}:${mm}:${ss},${ms}`;
}

/**
 * Rebuilds a valid UTF-8 .srt string from cues and translated text map,
 * prepending a starting watermark cue when there is safe lead-in space.
 */
export function buildSrt(
  cues: SrtCue[],
  translations: Map<number, string>
): string {
  const firstStartMs = cues[0] ? parseStartTimeMs(cues[0].timecode) : null;
  const hasLeadInSpace = firstStartMs !== null && firstStartMs >= 2_000;

  const lines: string[] = [];

  if (hasLeadInSpace) {
    const endMs = Math.min(4_500, firstStartMs - 500);
    lines.push(
      `1\n00:00:01,000 --> ${formatSrtTimeMs(endMs)}\n${START_WATERMARK_TEXT}`
    );
  }

  cues.forEach((cue, idx) => {
    const translatedText = translations.get(cue.id) ?? cue.text;
    const outputIndex = hasLeadInSpace ? idx + 2 : cue.index;
    lines.push(`${outputIndex}\n${cue.timecode}\n${translatedText}`);
  });

  return lines.join("\n\n") + "\n";
}
