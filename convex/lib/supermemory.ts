export const SUPERMEMORY_BASE = 'https://api.supermemory.ai';

export function memoryNamespace(ownerId: string): string {
  const safe = ownerId.replace(/[^a-zA-Z0-9_:-]/g, '_');
  return `user_${safe}`.slice(0, 120);
}

export function smHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

export async function smAddDocument(
  apiKey: string,
  namespace: string,
  doc: { id: string; content: string; metadata?: Record<string, string> },
): Promise<boolean> {
  try {
    const res = await fetch(`${SUPERMEMORY_BASE}/ns/${encodeURIComponent(namespace)}/document`, {
      method: 'POST',
      headers: smHeaders(apiKey),
      body: JSON.stringify({
        id: doc.id,
        content: doc.content,
        taskType: 'memory',
        dreaming: 'instant',
        metadata: doc.metadata,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function smSearch(
  apiKey: string,
  namespace: string,
  query: string,
  limit = 3,
): Promise<string[]> {
  try {
    const res = await fetch(`${SUPERMEMORY_BASE}/ns/${encodeURIComponent(namespace)}/search`, {
      method: 'POST',
      headers: smHeaders(apiKey),
      body: JSON.stringify({ query, searchMode: 'hybrid', limit }),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as {
      results?: Array<{ memory?: string; content?: string; chunk?: string; text?: string }>;
      memories?: Array<{ memory?: string; content?: string }>;
    };
    const rows = body.results ?? body.memories ?? [];
    const out: string[] = [];
    for (const row of rows) {
      const text = row.memory ?? (row as { content?: string }).content ?? (row as { chunk?: string }).chunk ?? (row as { text?: string }).text;
      if (typeof text === 'string' && text.trim()) out.push(text.trim());
    }
    return out.slice(0, limit);
  } catch {
    return [];
  }
}

export async function smDeleteDocument(apiKey: string, namespace: string, id: string): Promise<boolean> {
  try {
    const res = await fetch(`${SUPERMEMORY_BASE}/ns/${encodeURIComponent(namespace)}/document`, {
      method: 'DELETE',
      headers: smHeaders(apiKey),
      body: JSON.stringify({ ids: [id] }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
