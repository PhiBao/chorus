import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const callStatusValidator = v.union(
  v.literal('queued'),
  v.literal('calling'),
  v.literal('connected'),
  v.literal('completed'),
  v.literal('no_answer'),
  v.literal('voicemail'),
  v.literal('declined'),
  v.literal('failed'),
  v.literal('wrong_number'),
  v.literal('minor_declined'),
);

export default defineSchema({
  films: defineTable({
    ownerId: v.string(),
    recipientName: v.string(),
    relationship: v.string(),
    occasion: v.string(),
    prompt: v.string(),
    tone: v.union(v.literal('warm'), v.literal('funny'), v.literal('both')),
    status: v.union(
      v.literal('draft'),
      v.literal('calling'),
      v.literal('calls_complete'),
      v.literal('ready_to_direct'),
      v.literal('rendering'),
      v.literal('ready'),
      v.literal('failed'),
    ),
    timezone: v.string(),
    callWindow: v.union(v.literal('morning'), v.literal('afternoon'), v.literal('evening')),
    shareToken: v.string(),
    shareRevoked: v.boolean(),
    plan: v.optional(v.any()),
    costHedraCents: v.number(),
    costLlmCents: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_owner', ['ownerId'])
    .index('by_shareToken', ['shareToken']),

  filmPhotos: defineTable({
    filmId: v.id('films'),
    storageId: v.id('_storage'),
    order: v.number(),
    createdAt: v.number(),
  }).index('by_film', ['filmId']),

  contributors: defineTable({
    filmId: v.id('films'),
    name: v.string(),
    phone: v.string(),
    relationship: v.string(),
    timezone: v.string(),
    window: v.union(v.literal('morning'), v.literal('afternoon'), v.literal('evening')),
    consentAttestedAt: v.number(),
    consentVersion: v.string(),
    status: v.union(v.literal('active'), v.literal('opted_out'), v.literal('minor_declined')),
    attempts: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_film', ['filmId'])
    .index('by_phone', ['phone']),

  calls: defineTable({
    filmId: v.id('films'),
    contributorId: v.id('contributors'),
    status: callStatusValidator,
    attempt: v.number(),
    providerCallId: v.optional(v.string()),
    sipParticipantId: v.optional(v.string()),
    roomName: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    answeredAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    durationSec: v.optional(v.number()),
    recordingStorageId: v.optional(v.id('_storage')),
    recordingSeconds: v.optional(v.number()),
    transcriptText: v.optional(v.string()),
    transcript: v.optional(
      v.array(
        v.object({
          role: v.string(),
          text: v.string(),
          at: v.number(),
        }),
      ),
    ),
    consentRecording: v.boolean(),
    consentVersion: v.string(),
    outcome: v.optional(v.string()),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_film', ['filmId'])
    .index('by_contributor', ['contributorId'])
    .index('by_status', ['status']),

  callEvents: defineTable({
    callId: v.id('calls'),
    filmId: v.id('films'),
    type: v.string(),
    data: v.optional(v.any()),
    at: v.number(),
  })
    .index('by_call', ['callId'])
    .index('by_film', ['filmId']),

  clips: defineTable({
    filmId: v.id('films'),
    callId: v.id('calls'),
    contributorId: v.id('contributors'),
    startMs: v.number(),
    endMs: v.number(),
    transcriptExcerpt: v.string(),
    approved: v.boolean(),
    order: v.number(),
    creditName: v.string(),
    creditRelationship: v.string(),
    sceneId: v.optional(v.id('scenes')),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_film', ['filmId'])
    .index('by_call', ['callId']),

  scenes: defineTable({
    filmId: v.id('films'),
    clipId: v.optional(v.id('clips')),
    kind: v.union(v.literal('image'), v.literal('video'), v.literal('music')),
    status: v.union(v.literal('queued'), v.literal('generating'), v.literal('ready'), v.literal('failed')),
    providerJobId: v.optional(v.string()),
    model: v.optional(v.string()),
    prompt: v.optional(v.string()),
    assetStorageId: v.optional(v.id('_storage')),
    error: v.optional(v.string()),
    costCents: v.optional(v.number()),
    attempt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_film', ['filmId'])
    .index('by_clip', ['clipId'])
    .index('by_job', ['providerJobId']),

  renders: defineTable({
    filmId: v.id('films'),
    status: v.union(v.literal('queued'), v.literal('rendering'), v.literal('ready'), v.literal('failed')),
    manifest: v.optional(v.any()),
    assetStorageId: v.optional(v.id('_storage')),
    durationMs: v.optional(v.number()),
    error: v.optional(v.string()),
    costCents: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_film', ['filmId']),

  memories: defineTable({
    filmId: v.id('films'),
    contributorId: v.optional(v.id('contributors')),
    namespace: v.string(),
    docId: v.string(),
    summary: v.string(),
    createdAt: v.number(),
  })
    .index('by_film', ['filmId'])
    .index('by_contributor', ['contributorId']),

  optOuts: defineTable({
    phoneHash: v.string(),
    reason: v.optional(v.string()),
    createdAt: v.number(),
  }).index('by_phoneHash', ['phoneHash']),
});
