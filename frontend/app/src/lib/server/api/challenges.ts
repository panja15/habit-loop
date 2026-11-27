import { z } from 'zod';
import {
	challengeDetailResponseSchema,
	challengeInvitesResponseSchema,
	challengeListResponseSchema,
	challengeParticipantsResponseSchema,
	challengeProgressResponseSchema,
	type Challenge,
	type ChallengeInvite,
	type CreateChallengeInput
} from '$lib/schemas/challenge.schema';
import { gatewayFetch } from './client';

export async function listChallenges(
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Challenge[]> {
	const res = await gatewayFetch({
		path: '/api/v1/challenges',
		accessToken,
		correlationId,
		schema: challengeListResponseSchema,
		fetchImpl
	});
	return res.data.challenges;
}

export async function getChallenge(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Challenge> {
	const res = await gatewayFetch({
		path: `/api/v1/challenges/${encodeURIComponent(id)}`,
		accessToken,
		correlationId,
		schema: challengeDetailResponseSchema,
		fetchImpl
	});
	return res.data.challenge;
}

export async function createChallenge(
	input: CreateChallengeInput,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Challenge> {
	const res = await gatewayFetch({
		path: '/api/v1/challenges',
		method: 'POST',
		body: input,
		accessToken,
		correlationId,
		schema: challengeDetailResponseSchema,
		fetchImpl
	});
	return res.data.challenge;
}

export async function joinChallenge(
	challengeId: string,
	activityId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/challenges/${encodeURIComponent(challengeId)}/join`,
		method: 'POST',
		body: { activityId },
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function leaveChallenge(
	challengeId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/challenges/${encodeURIComponent(challengeId)}/leave`,
		method: 'POST',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function getChallengeProgress(
	challengeId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Record<string, unknown>> {
	const res = await gatewayFetch({
		path: `/api/v1/challenges/${encodeURIComponent(challengeId)}/progress`,
		accessToken,
		correlationId,
		schema: challengeProgressResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getChallengeParticipants(
	challengeId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
) {
	const res = await gatewayFetch({
		path: `/api/v1/challenges/${encodeURIComponent(challengeId)}/participants`,
		accessToken,
		correlationId,
		schema: challengeParticipantsResponseSchema,
		fetchImpl
	});
	return res.data.participants;
}

export async function sendChallengeInvite(
	challengeId: string,
	invitedUserId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/challenges/${encodeURIComponent(challengeId)}/invites`,
		method: 'POST',
		body: { invitedUserId },
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function listMyInvites(
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<ChallengeInvite[]> {
	const res = await gatewayFetch({
		path: '/api/v1/challenge-invites/my-invites',
		accessToken,
		correlationId,
		schema: challengeInvitesResponseSchema,
		fetchImpl
	});
	return res.data.invites;
}

export async function respondToInvite(
	inviteId: string,
	decision: 'accept' | 'reject',
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/challenge-invites/${encodeURIComponent(inviteId)}/${decision}`,
		method: 'POST',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}
