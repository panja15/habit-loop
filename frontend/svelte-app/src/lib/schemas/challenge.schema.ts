import { z } from 'zod';

export const challengeSchema = z.object({
	id: z.string(),
	title: z.string(),
	description: z.string().nullable().optional(),
	visibility: z.enum(['private', 'public']).or(z.string()).default('private'),
	targetCount: z.number().int().positive().default(1),
	startDate: z.string(),
	endDate: z.string(),
	timezone: z.string().default('UTC'),
	participantCount: z.number().optional(),
	currentProgress: z.number().optional(),
	isJoined: z.boolean().optional(),
	createdBy: z.string().optional(),
	creatorUserId: z.string().optional()
});

export const challengeInviteSchema = z.object({
	id: z.string(),
	challengeId: z.string(),
	challengeTitle: z.string().optional(),
	invitedUserId: z.string(),
	invitedBy: z.string().optional(),
	status: z.enum(['pending', 'accepted', 'rejected', 'expired']).or(z.string()).default('pending'),
	expiresAt: z.string().nullable().optional(),
	createdAt: z.string().optional()
});

export const challengeListResponseSchema = z.object({
	status: z.literal('success'),
	data: z.object({
		challenges: z.array(challengeSchema)
	})
});

export const challengeDetailResponseSchema = z.object({
	status: z.literal('success'),
	data: z.object({
		challenge: challengeSchema
	})
});

export const challengeProgressResponseSchema = z.object({
	status: z.literal('success'),
	data: z.record(z.unknown())
});

export const challengeParticipantsResponseSchema = z.object({
	status: z.literal('success'),
	data: z.object({
		participants: z
			.array(
				z.object({
					userId: z.string(),
					activityId: z.string().optional(),
					progress: z.number().optional(),
					joinedAt: z.string().optional()
				})
			)
			.default([])
	})
});

export const challengeInvitesResponseSchema = z.object({
	status: z.literal('success'),
	data: z.object({
		invites: z.array(challengeInviteSchema)
	})
});

export const createChallengeInputSchema = z.object({
	title: z.string().trim().min(1, 'Title is required').max(120),
	description: z.string().trim().max(500).optional(),
	visibility: z.enum(['private', 'public']).default('private'),
	targetCount: z.coerce.number().int().min(1).max(10000),
	startDate: z.string().min(1, 'Start date is required'),
	endDate: z.string().min(1, 'End date is required'),
	timezone: z.string().trim().min(1).default('UTC')
});

export type Challenge = z.infer<typeof challengeSchema>;
export type ChallengeInvite = z.infer<typeof challengeInviteSchema>;
export type CreateChallengeInput = z.infer<typeof createChallengeInputSchema>;
