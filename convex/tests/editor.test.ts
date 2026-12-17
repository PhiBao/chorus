import { describe, expect, it } from 'vitest';
import { buildEditorPrompt, extractJsonObject, fallbackPlan, validatePlan, type PlanClipInput } from '../lib/filmPlan';

const film = { recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm' };
const clips: PlanClipInput[] = [
  { _id: 'c1', order: 0, creditName: 'Aunt Mai', creditRelationship: 'sister', startMs: 5000, endMs: 35000, transcriptExcerpt: 'He fixed my bike in the rain.', durationSec: 60 },
  { _id: 'c2', order: 1, creditName: 'Uncle Nam', creditRelationship: 'brother', startMs: 10000, endMs: 40000, transcriptExcerpt: 'He taught me to swim.', durationSec: 70 },
];

describe('film plan', () => {
  it('builds a deterministic fallback plan with valid trims', () => {
    const plan = fallbackPlan(film, clips);
    expect(plan.source).toBe('fallback');
    expect(plan.chapters).toHaveLength(2);
    expect(plan.chapters[0].clipId).toBe('c1');
    expect(plan.chapters[1].clipId).toBe('c2');
    for (const ch of plan.chapters) {
      expect(ch.endMs - ch.startMs).toBeGreaterThanOrEqual(15000);
      expect(ch.endMs - ch.startMs).toBeLessThanOrEqual(45000);
    }
  });

  it('validates a good agent plan and rejects bad trims, duplicates, and missing clips', () => {
    const good = {
      chapters: [
        { clipId: 'c1', title: 'The bike', startMs: 5000, endMs: 30000, scenePrompt: 'watercolor rain and bicycle' },
        { clipId: 'c2', title: 'Swim lessons', startMs: 10000, endMs: 40000, scenePrompt: 'watercolor lake at dawn' },
      ],
      intro: 'For Dad',
      outro: 'With love',
      musicPrompt: 'soft piano',
    };
    expect(validatePlan(good, film, clips)?.source).toBe('agent');
    expect(validatePlan({ ...good, chapters: [{ ...good.chapters[0], endMs: 12000 }, good.chapters[1]] }, film, clips)).toBeNull();
    expect(validatePlan({ ...good, chapters: [good.chapters[0], good.chapters[0]] }, film, clips)).toBeNull();
    expect(validatePlan({ ...good, chapters: [good.chapters[0]] }, film, clips)).toBeNull();
    expect(validatePlan({ ...good, intro: '' }, film, clips)).toBeNull();
    expect(validatePlan({ ...good, chapters: [{ ...good.chapters[0], endMs: 999000 }, good.chapters[1]] }, film, clips)).toBeNull();
  });

  it('extracts JSON from fenced model text and builds a prompt with every clip', () => {
    const text = '```json\n{"chapters":[],"intro":"x","outro":"y","musicPrompt":"z"}\n```';
    expect(extractJsonObject(text)).toMatchObject({ intro: 'x' });
    const prompt = buildEditorPrompt(film, clips);
    expect(prompt).toContain('c1');
    expect(prompt).toContain('c2');
    expect(prompt).toContain('Dad');
  });
});
