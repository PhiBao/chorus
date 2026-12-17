import { LIMITS } from './validation';

export type PlanClipInput = {
  _id: string;
  order: number;
  creditName: string;
  creditRelationship: string;
  startMs: number;
  endMs: number;
  transcriptExcerpt: string;
  durationSec: number;
};

export type PlanChapter = {
  clipId: string;
  order: number;
  title: string;
  startMs: number;
  endMs: number;
  scenePrompt: string;
  reason: string;
};

export type FilmPlan = {
  chapters: PlanChapter[];
  intro: string;
  outro: string;
  musicPrompt: string;
  source: 'agent' | 'fallback';
};

export type FilmForPlan = {
  recipientName: string;
  relationship: string;
  occasion: string;
  prompt: string;
  tone: string;
};

export function clampTrim(startMs: number, endMs: number, callDurationMs: number): { startMs: number; endMs: number } {
  const maxEnd = Math.max(LIMITS.CLIP_MIN_MS, callDurationMs);
  let start = Math.max(0, Math.min(startMs, maxEnd - LIMITS.CLIP_MIN_MS));
  let end = Math.min(Math.max(endMs, start + LIMITS.CLIP_MIN_MS), maxEnd);
  if (end - start > LIMITS.CLIP_MAX_MS) end = start + LIMITS.CLIP_MAX_MS;
  if (end - start < LIMITS.CLIP_MIN_MS) {
    end = Math.min(maxEnd, start + LIMITS.CLIP_MIN_MS);
    start = Math.max(0, end - LIMITS.CLIP_MIN_MS);
  }
  return { startMs: Math.round(start), endMs: Math.round(end) };
}

export function fallbackPlan(film: FilmForPlan, clips: PlanClipInput[]): FilmPlan {
  const sorted = [...clips].sort((a, b) => a.order - b.order);
  const chapters: PlanChapter[] = sorted.map((clip, index) => {
    const trim = clampTrim(clip.startMs, clip.endMs, clip.durationSec * 1000);
    const snippet = clip.transcriptExcerpt.replace(/\s+/g, ' ').trim().slice(0, 180);
    return {
      clipId: clip._id,
      order: index,
      title: `${clip.creditName} on ${film.recipientName}`,
      startMs: trim.startMs,
      endMs: trim.endMs,
      scenePrompt: `Soft watercolor illustration inspired by this memory: ${snippet || `a warm memory of ${film.recipientName}`}. Warm paper texture, gentle light, no text, no faces.`,
      reason: `A concrete memory from ${clip.creditName} that fits the ${film.tone} tone of the film.`,
    };
  });
  return {
    chapters,
    intro: `For ${film.recipientName} — ${film.occasion}`,
    outro: `Made with love by the people who know ${film.recipientName} best.`,
    musicPrompt: 'Gentle, warm solo piano with soft strings, slow and hopeful, instrumental',
    source: 'fallback',
  };
}

export function validatePlan(raw: unknown, _film: FilmForPlan, clips: PlanClipInput[]): FilmPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawChapters = obj.chapters;
  if (!Array.isArray(rawChapters) || rawChapters.length === 0) return null;
  const clipById = new Map(clips.map((c) => [c._id, c]));
  const seen = new Set<string>();
  const chapters: PlanChapter[] = [];
  for (const item of rawChapters) {
    if (!item || typeof item !== 'object') return null;
    const ch = item as Record<string, unknown>;
    const clipId = typeof ch.clipId === 'string' ? ch.clipId : '';
    const clip = clipById.get(clipId);
    if (!clip || seen.has(clipId)) return null;
    seen.add(clipId);
    const startMs = typeof ch.startMs === 'number' ? ch.startMs : clip.startMs;
    const endMs = typeof ch.endMs === 'number' ? ch.endMs : clip.endMs;
    const durationMs = clip.durationSec * 1000;
    if (startMs < 0 || endMs > durationMs + 1000) return null;
    const length = endMs - startMs;
    if (length < LIMITS.CLIP_MIN_MS || length > LIMITS.CLIP_MAX_MS) return null;
    const title = typeof ch.title === 'string' ? ch.title.trim().slice(0, 120) : '';
    const scenePrompt = typeof ch.scenePrompt === 'string' ? ch.scenePrompt.trim().slice(0, 600) : '';
    if (!title || !scenePrompt) return null;
    const reason = typeof ch.reason === 'string' && ch.reason.trim()
      ? ch.reason.trim().slice(0, 200)
      : 'Chosen for its concrete detail and emotional fit.';
    chapters.push({
      clipId,
      order: chapters.length,
      title,
      startMs: Math.round(startMs),
      endMs: Math.round(endMs),
      scenePrompt,
      reason,
    });
  }
  if (chapters.length !== clips.length) return null;
  const intro = typeof obj.intro === 'string' ? obj.intro.trim().slice(0, 200) : '';
  const outro = typeof obj.outro === 'string' ? obj.outro.trim().slice(0, 200) : '';
  const musicPrompt = typeof obj.musicPrompt === 'string' ? obj.musicPrompt.trim().slice(0, 300) : '';
  if (!intro || !outro || !musicPrompt) return null;
  return { chapters, intro, outro, musicPrompt, source: 'agent' };
}

export function extractJsonObject(text: string): unknown | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function buildEditorPrompt(film: FilmForPlan, clips: PlanClipInput[], priorMemories: string[] = []): string {
  const clipLines = clips
    .sort((a, b) => a.order - b.order)
    .map(
      (c) =>
        `- clipId: ${c._id} | credit: ${c.creditName} (${c.creditRelationship}) | durationSec: ${c.durationSec} | excerpt: ${c.transcriptExcerpt.slice(0, 300)}`,
    )
    .join('\n');
  return `You are the editor of a short personal film.
Recipient: ${film.recipientName} (${film.relationship})
Occasion: ${film.occasion}
Prompt the contributors answered: ${film.prompt}
Tone: ${film.tone}

Clips (all approved, with consent):
${clipLines}
${priorMemories.length ? `
Earlier remembered context (avoid repeating the same story angle if possible):
- ${priorMemories.join('\n- ')}
` : ''}

Return ONLY a JSON object with this shape:
{
  "chapters": [
    { "clipId": "<exact id>", "title": "<short chapter title>", "startMs": <number>, "endMs": <number>, "scenePrompt": "<impressionistic watercolor scene describing the memory; no text, no real-person likeness>", "reason": "<one short editorial reason for choosing this moment and trim>" }
  ],
  "intro": "<one short title card line>",
  "outro": "<one short closing credit line>",
  "musicPrompt": "<short prompt for an instrumental background score>"
}
Rules:
- Include every clip exactly once, ordered into a natural emotional arc (open warm, build, land softly).
- Each trim must be 15–45 seconds, within 0 and durationSec*1000.
- Titles and credits stay warm, plain, and specific. No emojis. No invented facts.`;
}
