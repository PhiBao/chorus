export const TREG_API_BASE = 'https://treg.to';

export const TREG_MODELS = {
  image: 'replicate.image-gen.flux-schnell',
  imagePredictionsPath: 'replicate/predictions',
  music: 'google-ai.music-gen.lyria-3-clip',
  musicModel: 'lyria-3-clip-preview',
} as const;

export const TREG_COSTS_CENTS = {
  image: 1, // $0.003 billed per image, rounded up to 1 cent for the film cap ledger
  music: 4, // $0.04 per 30s clip
} as const;

export function buildTregImageBody(prompt: string) {
  return {
    input: {
      prompt,
      num_outputs: 1,
      aspect_ratio: '16:9',
      output_format: 'png',
    },
  };
}

export function tregAuthHeaders(apiKey: string): Record<string, string> {
  return {
    'X-Treg-Token': apiKey,
    'Content-Type': 'application/json',
  };
}

export function parseReplicatePrediction(payload: unknown): {
  id?: string;
  status?: string;
  outputUrls: string[];
  error?: string;
} {
  const p = (payload ?? {}) as {
    id?: string;
    status?: string;
    output?: string | string[] | null;
    error?: string | null;
  };
  const outputUrls: string[] = [];
  if (typeof p.output === 'string') outputUrls.push(p.output);
  else if (Array.isArray(p.output)) {
    for (const item of p.output) if (typeof item === 'string') outputUrls.push(item);
  }
  return {
    id: p.id,
    status: p.status,
    outputUrls,
    error: p.error ?? undefined,
  };
}

export function buildTregMusicBody(prompt: string) {
  return {
    contents: [{ parts: [{ text: prompt }] }],
  };
}

export function parseTregMusicResponse(payload: unknown): { base64?: string; mimeType?: string } {
  const p = (payload ?? {}) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { data?: string; mimeType?: string };
          inline_data?: { data?: string; mime_type?: string };
        }>;
      };
    }>;
  };
  const parts = p.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    const data = inline?.data;
    if (typeof data === 'string' && data.length > 0) {
      const mime = (inline as { mimeType?: string; mime_type?: string }).mimeType ??
        (inline as { mimeType?: string; mime_type?: string }).mime_type;
      return { base64: data, mimeType: mime };
    }
  }
  return {};
}
