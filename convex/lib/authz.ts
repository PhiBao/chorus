import { MutationCtx, QueryCtx } from '../_generated/server';
import { Doc, Id } from '../_generated/dataModel';

export async function requireOwnerId(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error('Not authenticated');
  }
  return identity.subject;
}

export async function requireOwnedFilm(
  ctx: QueryCtx | MutationCtx,
  filmId: Id<'films'>,
): Promise<{ ownerId: string; film: Doc<'films'> }> {
  const ownerId = await requireOwnerId(ctx);
  const film = await ctx.db.get(filmId);
  if (!film || film.ownerId !== ownerId) {
    throw new Error('Film not found');
  }
  return { ownerId, film };
}

export async function requireOwnedContributor(
  ctx: QueryCtx | MutationCtx,
  contributorId: Id<'contributors'>,
): Promise<{ ownerId: string; contributor: Doc<'contributors'>; film: Doc<'films'> }> {
  const contributor = await ctx.db.get(contributorId);
  if (!contributor) {
    throw new Error('Contributor not found');
  }
  const { ownerId, film } = await requireOwnedFilm(ctx, contributor.filmId);
  return { ownerId, contributor, film };
}
