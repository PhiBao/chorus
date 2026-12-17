export const HEDRA_API_BASE = 'https://api.hedra.com/v3';

export const HEDRA_MODELS = {
  image: 'flux2-klein-9b',
  video: 'kling-25-turbo',
  music: 'elevenlabs-music',
} as const;

export const HEDRA_COSTS_CENTS = {
  image: 2,
  video5s: 36,
  music30s: 31,
} as const;

export const HEDRA_TIMEOUTS_MS = {
  image: 90_000,
  video: 180_000,
  music: 180_000,
} as const;

export type HedraKind = 'image' | 'video' | 'music';

export function hedraAuthHeader(apiKey: string): string {
  return `Key ${apiKey}`;
}

export function buildImageInput(prompt: string) {
  return {
    prompt,
    aspect_ratio: '16:9',
    num_outputs: 1,
    output_format: 'png',
    enhance_prompt: false,
  };
}

export function buildVideoInput(prompt: string) {
  return {
    prompt,
    aspect_ratio: '16:9',
    resolution: '1080p',
    duration_ms: 5000,
  };
}

export function buildMusicInput(prompt: string, durationMs = 30_000) {
  return {
    prompt,
    duration_ms: durationMs,
    force_instrumental: true,
  };
}

export function buildHedraJob(kind: HedraKind, prompt: string): { model: string; input: Record<string, unknown>; estimatedCents: number } {
  if (kind === 'image') {
    return { model: HEDRA_MODELS.image, input: buildImageInput(prompt), estimatedCents: HEDRA_COSTS_CENTS.image };
  }
  if (kind === 'video') {
    return { model: HEDRA_MODELS.video, input: buildVideoInput(prompt), estimatedCents: HEDRA_COSTS_CENTS.video5s };
  }
  return { model: HEDRA_MODELS.music, input: buildMusicInput(prompt), estimatedCents: HEDRA_COSTS_CENTS.music30s };
}

export function canonicalHedraString(input: {
  timestamp: string;
  id: string;
  event: string;
  redelivery: string;
  bodySha256Hex: string;
}): string {
  return [input.timestamp, input.id, input.event, input.redelivery, input.bodySha256Hex].join('\n');
}

export function isFreshTimestamp(timestamp: string, nowMs: number = Date.now(), windowSec = 300): boolean {
  const ts = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(ts)) return false;
  return Math.abs(Math.floor(nowMs / 1000) - ts) <= windowSec;
}

export function extractJobOutput(payload: {
  job_id?: string;
  status?: string;
  outputs?: Array<{ status?: string; url?: string; content_type?: string; error?: string | null }>;
  error?: unknown;
}): { jobId: string; status: 'COMPLETED' | 'FAILED' | 'OTHER'; url?: string; error?: string } {
  const jobId = payload.job_id ?? '';
  const status = payload.status === 'COMPLETED' ? 'COMPLETED' : payload.status === 'FAILED' ? 'FAILED' : 'OTHER';
  const first = payload.outputs?.[0];
  if (status === 'COMPLETED') {
    if (!first || first.status !== 'COMPLETED' || !first.url) {
      return { jobId, status: 'FAILED', error: first?.error ?? 'No downloadable output' };
    }
    return { jobId, status, url: first.url };
  }
  if (status === 'FAILED') {
    const err = typeof payload.error === 'string' ? payload.error : JSON.stringify(payload.error ?? 'Job failed');
    return { jobId, status, error: err };
  }
  return { jobId, status };
}
