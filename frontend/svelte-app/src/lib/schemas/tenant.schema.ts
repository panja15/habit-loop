import { z } from 'zod';
import { roleSchema, tenantSummarySchema } from './auth.schema';

export const tenantMembershipSchema = tenantSummarySchema.extend({
	status: z.string().default('active')
});

export const tenantListResponseSchema = z.object({
	tenants: z.array(tenantMembershipSchema)
});

export const createTenantInputSchema = z.object({
	name: z.string().trim().min(1, 'Workspace name is required').max(80, 'Max 80 characters')
});

export const createTenantResponseSchema = z.object({
	tenant: tenantMembershipSchema,
	accessToken: z.string().min(1),
	refreshToken: z.string().min(1)
});

export const tenantInviteSchema = z.object({
	id: z.string(),
	tenantId: z.string(),
	email: z.string(),
	role: roleSchema,
	expiresAt: z.string(),
	createdAt: z.string().optional()
});

export const createInviteInputSchema = z.object({
	email: z.string().trim().email('Enter a valid email address').max(255),
	role: roleSchema.default('member')
});

export const createInviteResponseSchema = z.object({
	invite: tenantInviteSchema,
	token: z.string().min(1)
});

export const listInvitesResponseSchema = z.object({
	invites: z.array(tenantInviteSchema)
});

export const acceptInviteResponseSchema = z.object({
	tenant: tenantMembershipSchema,
	accessToken: z.string().min(1),
	refreshToken: z.string().min(1)
});

export const tenantMemberSchema = z.object({
	userId: z.string(),
	email: z.string(),
	role: roleSchema,
	status: z.string(),
	joinedAt: z.string().optional()
});

export const listMembersResponseSchema = z.object({
	members: z.array(tenantMemberSchema)
});

export type TenantMembership = z.infer<typeof tenantMembershipSchema>;
export type TenantInvite = z.infer<typeof tenantInviteSchema>;
export type TenantMember = z.infer<typeof tenantMemberSchema>;
export type CreateTenantResponse = z.infer<typeof createTenantResponseSchema>;
export type CreateInviteResponse = z.infer<typeof createInviteResponseSchema>;
export type AcceptInviteResponse = z.infer<typeof acceptInviteResponseSchema>;
