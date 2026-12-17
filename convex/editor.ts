'use node';

import { action, internalAction } from './_generated/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { Agent } from '@mastra/core/agent';
import { createOpenAI } from '@ai-sdk/openai';
import { buildEditorPrompt, extractJsonObject, fallbackPlan, validatePlan, type FilmForPlan, type PlanClipInput } from './lib/filmPlan';

export const planFilm = internalAction({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ ok: boolean; source: string; chapters: number; error?: string }> => {
    const input = await ctx.runQuery(internal.clips.getPlanInput, { filmId: args.filmId });
    if (!input || input.clips.length === 0) {
      return { ok: false, source: 'none', chapters: 0, error: 'No approved clips to plan' };
    }
    const film = input.film as FilmForPlan;
    const clips = input.clips as PlanClipInput[];
    let plan = null;
    let error: string | undefined;
    const apiKey = process.env.FIREWORKS_API_KEY;
    if (apiKey) {
      try {
        const provider = createOpenAI({
          apiKey,
          baseURL: process.env.LLM_BASE_URL ?? 'https://api.fireworks.ai/inference/v1',
        });
        const editor = new Agent({
          id: 'chorus-editor',
          name: 'Chorus Editor',
          instructions:
            'You are a careful film editor. You answer only with valid JSON matching the requested shape. You never invent facts about contributors.',
          model: provider(process.env.CALL_AGENT_MODEL ?? 'auto') as never,
        });
        let priorMemories: string[] = [];
        try {
          priorMemories = await ctx.runAction(internal.memories.recallForFilm, { filmId: args.filmId });
        } catch {
          priorMemories = [];
        }
        const result = await editor.generate(buildEditorPrompt(film, clips, priorMemories));
        const text = typeof result.text === 'string' ? result.text : '';
        const parsed = extractJsonObject(text);
        plan = validatePlan(parsed, film, clips);
        if (!plan) error = 'Agent returned an invalid plan; used deterministic fallback';
      } catch (err) {
        error = `Editor agent failed: ${err instanceof Error ? err.message : 'unknown error'}; used deterministic fallback`;
      }
    } else {
      error = 'FIREWORKS_API_KEY not set; used deterministic fallback';
    }
    if (!plan) {
      plan = fallbackPlan(film, clips);
    }
    await ctx.runMutation(internal.films.setPlan, { filmId: args.filmId, plan });
    return { ok: true, source: plan.source, chapters: plan.chapters.length, error };
  },
});


/** Owner-facing action: plan a film with the Mastra editor (falls back deterministically). */
export const planFilmForOwner = action({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ ok: boolean; source: string; chapters: number; error?: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Not authenticated');
    const film = await ctx.runQuery(internal.films.getOwnedForAction, {
      filmId: args.filmId,
      ownerId: identity.subject,
    });
    if (!film) throw new Error('Film not found');
    return await ctx.runAction(internal.editor.planFilm, { filmId: args.filmId });
  },
});
