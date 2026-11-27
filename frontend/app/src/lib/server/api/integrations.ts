import { z } from 'zod';
import {
	integrationCreateResponseSchema,
	integrationDetailResponseSchema,
	integrationEventsResponseSchema,
	integrationLinkCreateResponseSchema,
	integrationLinksResponseSchema,
	integrationListResponseSchema,
	rotateSecretResponseSchema,
	type CreateIntegrationInput,
	type CreateIntegrationLinkInput,
	type Integration,
	type IntegrationEvent,
	type IntegrationLink,
	type IntegrationWithSecret
} from '$lib/schemas/integration.schema';
import { gatewayFetch } from './client';

export async function listIntegrations(
	accessToken: string,
	status?: 'active' | 'inactive' | 'revoked',
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Integration[]> {
	const qs = status ? `?status=${encodeURIComponent(status)}` : '';
	const res = await gatewayFetch({
		path: `/api/v1/integrations${qs}`,
		accessToken,
		correlationId,
		schema: integrationListResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getIntegration(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Integration> {
	const res = await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}`,
		accessToken,
		correlationId,
		schema: integrationDetailResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function createIntegration(
	input: CreateIntegrationInput,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<IntegrationWithSecret> {
	const res = await gatewayFetch({
		path: '/api/v1/integrations',
		method: 'POST',
		body: input,
		accessToken,
		correlationId,
		schema: integrationCreateResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function rotateIntegrationSecret(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<string> {
	const res = await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}/rotate-secret`,
		method: 'POST',
		accessToken,
		correlationId,
		schema: rotateSecretResponseSchema,
		fetchImpl
	});
	return res.data.secret;
}

export async function revokeIntegration(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}`,
		method: 'DELETE',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function listIntegrationLinks(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<IntegrationLink[]> {
	const res = await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}/links`,
		accessToken,
		correlationId,
		schema: integrationLinksResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function createIntegrationLink(
	id: string,
	input: CreateIntegrationLinkInput,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<IntegrationLink> {
	const res = await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}/links`,
		method: 'POST',
		body: input,
		accessToken,
		correlationId,
		schema: integrationLinkCreateResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function deleteIntegrationLink(
	id: string,
	linkId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}/links/${encodeURIComponent(linkId)}`,
		method: 'DELETE',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function listIntegrationEvents(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<IntegrationEvent[]> {
	const res = await gatewayFetch({
		path: `/api/v1/integrations/${encodeURIComponent(id)}/events`,
		accessToken,
		correlationId,
		schema: integrationEventsResponseSchema,
		fetchImpl
	});
	return res.data;
}
