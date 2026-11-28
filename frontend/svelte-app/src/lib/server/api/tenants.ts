import { z } from 'zod';
import {
	acceptInviteResponseSchema,
	createInviteResponseSchema,
	createTenantResponseSchema,
	listInvitesResponseSchema,
	listMembersResponseSchema,
	tenantListResponseSchema,
	type AcceptInviteResponse,
	type CreateInviteResponse,
	type CreateTenantResponse,
	type TenantInvite,
	type TenantMember,
	type TenantMembership
} from '$lib/schemas/tenant.schema';
import type { Role } from '$lib/schemas/auth.schema';
import { gatewayFetch } from './client';

export async function listTenants(
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<TenantMembership[]> {
	const res = await gatewayFetch({
		path: '/api/v1/tenants',
		accessToken,
		correlationId,
		schema: tenantListResponseSchema,
		fetchImpl
	});
	return res.tenants;
}

export function createTenant(
	name: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<CreateTenantResponse> {
	return gatewayFetch({
		path: '/api/v1/tenants',
		method: 'POST',
		body: { name },
		accessToken,
		correlationId,
		schema: createTenantResponseSchema,
		fetchImpl
	});
}

export function acceptTenantInvite(
	token: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<AcceptInviteResponse> {
	return gatewayFetch({
		path: '/api/v1/tenant-invites/accept',
		method: 'POST',
		body: { token },
		accessToken,
		correlationId,
		schema: acceptInviteResponseSchema,
		fetchImpl
	});
}

export async function listTenantMembers(
	tenantId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<TenantMember[]> {
	const res = await gatewayFetch({
		path: `/api/v1/tenants/${encodeURIComponent(tenantId)}/members`,
		accessToken,
		correlationId,
		schema: listMembersResponseSchema,
		fetchImpl
	});
	return res.members;
}

export async function updateTenantMemberRole(
	tenantId: string,
	userId: string,
	role: Role,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(userId)}`,
		method: 'PATCH',
		body: { role },
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function removeTenantMember(
	tenantId: string,
	userId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(userId)}`,
		method: 'DELETE',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function listTenantInvites(
	tenantId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<TenantInvite[]> {
	const res = await gatewayFetch({
		path: `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites`,
		accessToken,
		correlationId,
		schema: listInvitesResponseSchema,
		fetchImpl
	});
	return res.invites;
}

export function createTenantInvite(
	tenantId: string,
	input: { email: string; role: Role },
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<CreateInviteResponse> {
	return gatewayFetch({
		path: `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites`,
		method: 'POST',
		body: input,
		accessToken,
		correlationId,
		schema: createInviteResponseSchema,
		fetchImpl
	});
}

export async function revokeTenantInvite(
	tenantId: string,
	inviteId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites/${encodeURIComponent(inviteId)}`,
		method: 'DELETE',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}
