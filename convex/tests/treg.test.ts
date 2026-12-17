import { describe, expect, it } from 'vitest';
import { buildTregMusicBody, parseTregMusicResponse } from '../lib/treg';

describe('treg music helpers', () => {
  it('builds a Lyria contents request', () => {
    const body = buildTregMusicBody('warm piano');
    expect(body.contents[0].parts[0].text).toBe('warm piano');
  });

  it('extracts inline audio from a Lyria response', () => {
    const parsed = parseTregMusicResponse({
      candidates: [
        {
          content: {
            parts: [
              { text: '<instrumental>' },
              { inlineData: { mimeType: 'audio/mpeg', data: 'SUQz' } },
            ],
          },
        },
      ],
    });
    expect(parsed.base64).toBe('SUQz');
    expect(parsed.mimeType).toBe('audio/mpeg');
    expect(parseTregMusicResponse({ candidates: [] })).toEqual({});
  });
});
