import { WorkflowManager, start, type WorkflowId } from '@convex-dev/workflow';
import { v } from 'convex/values';
import { components, internal } from './_generated/api';
import { mutation } from './_generated/server';
import { requireOwnedFilm } from './lib/authz';
import { LIMITS, assert } from './lib/validation';

export const workflow = new WorkflowManager(components.workflow);

export const filmCallsWorkflow = workflow
  .define({
    args: { filmId: v.id('films'), contributorIds: v.array(v.id('contributors')) },
    returns: v.null(),
  })
  .handler(async (step, args): Promise<null> => {
    for (const contributorId of args.contributorIds) {
      await step.runAction(internal.calls.dialContributor, {
        filmId: args.filmId,
        contributorId,
      });
    }
    return null;
  });

export const startFilmCalls = mutation({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ workflowId: WorkflowId; queued: number }> => {
    const { film } = await requireOwnedFilm(ctx, args.filmId);
    assert(film.status === 'draft' || film.status === 'calling' || film.status === 'calls_complete', 'Film cannot start calls in its current status');
    const contributors = await ctx.db
      .query('contributors')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    const eligible = contributors.filter((c) => c.status === 'active' && c.attempts < LIMITS.MAX_ATTEMPTS);
    assert(eligible.length > 0, 'No eligible contributors to call');
    const workflowId: WorkflowId = await start(ctx, internal.workflows.filmCallsWorkflow, {
      filmId: args.filmId,
      contributorIds: eligible.map((c) => c._id),
    });
    return { workflowId, queued: eligible.length };
  },
});


export const startContributorCall = mutation({
  args: { filmId: v.id('films'), contributorId: v.id('contributors') },
  handler: async (ctx, args): Promise<{ workflowId: WorkflowId; queued: number }> => {
    await requireOwnedFilm(ctx, args.filmId);
    const contributor = await ctx.db.get(args.contributorId);
    assert(contributor && contributor.filmId === args.filmId, 'Contributor not found on this film');
    assert(contributor.status === 'active', 'Contributor is not eligible for a call');
    assert(contributor.attempts < LIMITS.MAX_ATTEMPTS, 'No call attempts left for this contributor');
    const workflowId: WorkflowId = await start(ctx, internal.workflows.filmCallsWorkflow, {
      filmId: args.filmId,
      contributorIds: [args.contributorId],
    });
    return { workflowId, queued: 1 };
  },
});
