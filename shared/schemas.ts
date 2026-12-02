import {z} from 'zod';

export const userRoleSchema = z.enum(['coordinator_a', 'coordinator_b', 'administrator']);
export const coordinatorIdSchema = z.enum(['coordinator_a', 'coordinator_b']);
export const incidentPrioritySchema = z.enum(['low', 'medium', 'high', 'critical']);

export const coordinatorActionSchema = z.enum(['ACCEPT', 'HANDOVER', 'RELEASE']);

export const createIncidentSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(600),
  location: z.string().trim().min(2, 'Location is required').max(120),
  priority: incidentPrioritySchema,
  imageRef: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) =>
        val.startsWith('/uploads/') ||
        val.startsWith('/src/assets/images/'),
      'Invalid image reference'
    )
    .nullable()
    .optional(),
});

export const uploadImageSchema = z.object({
  dataUrl: z
    .string()
    .min(20, 'Image data is required')
    .max(8_000_000, 'Image payload is too large (max 5 MB file)'),
  fileName: z.string().trim().min(1).max(200).optional(),
});

export const submitClaimSchema = z.object({
  incidentId: z.string().trim().min(1),
  coordinatorId: coordinatorIdSchema,
  responderId: z.string().trim().max(120).optional().default(''),
  action: coordinatorActionSchema.optional().default('ACCEPT'),
  baseOwnershipVersion: z.number().int().min(0).optional(),
  eventId: z.string().trim().min(1).max(120).optional(),
});

export const setConnectivitySchema = z.object({
  coordinatorId: coordinatorIdSchema,
  connected: z.boolean(),
});

export const deliverPendingSchema = z.object({
  coordinatorId: coordinatorIdSchema.optional(),
});

export const replayEventSchema = z.object({
  eventId: z.string().trim().min(1),
  incidentId: z.string().trim().min(1),
  responderId: z.string().trim().max(120),
  action: coordinatorActionSchema.optional().default('ACCEPT'),
  coordinatorId: coordinatorIdSchema,
  baseOwnershipVersion: z.number().int().min(0),
  localSequence: z.number().int().min(1),
  logicalTime: z.number().int().min(1),
});

export const resolveConflictSchema = z.object({
  incidentId: z.string().trim().min(1),
  actorRole: userRoleSchema,
  winningResponderId: z.string().trim().min(1),
  resolutionNote: z.string().trim().min(3, 'Provide a brief reason for the decision').max(300),
});

export const globalNetworkSchema = z.object({
  connected: z.boolean(),
});

export const networkSettingsSchema = z.object({
  seed: z.number().int().min(1).max(2147483647),
  delayTicks: z.number().int().min(0).max(5),
  dropRatePercent: z.number().int().min(0).max(100),
  duplicateRatePercent: z.number().int().min(0).max(100),
  outOfOrderEnabled: z.boolean(),
});

export const retryMessageSchema = z.object({
  messageId: z.string().trim().min(1),
});

export const runEvaluationSchema = z.object({
  scenarioId: z
    .enum(['flood_partition', 'loss_and_duplicates', 'handover_and_stale'])
    .optional()
    .default('flood_partition'),
  seed: z.number().int().min(1).max(2147483647).optional().default(20260401),
  trialCount: z.number().int().min(4).max(30).optional().default(12),
});

export const explainIncidentSchema = z.object({
  incidentId: z.string().trim().min(1),
  language: z.enum(['en', 'kn', 'hi']).default('en'),
  topic: z
    .enum([
      'incident_overview',
      'event_summary',
      'why_conflict',
      'final_ownership',
      'custom',
    ])
    .default('incident_overview'),
  customQuestion: z.string().trim().max(300).optional(),
});
