import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createInviteInputSchema } from '$lib/schemas/tenant.schema';
import {
	createTenantInvite,
	listTenantInvites,
	listTenantMembers,
	removeTenantMember,
	revokeTenantInvite,
	updateTenantMemberRole
} from '$lib/server/api/tenants';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	if (locals.session.role !== 'admin') {
		throw error(403, 'Only workspace admins can manage workspace settings.');
	}

	const tenantId = locals.session.tenantId;
	const [members, invites] = await Promise.all([
		listTenantMembers(tenantId, locals.session.accessToken, locals.correlationId),
		listTenantInvites(tenantId, locals.session.accessToken, locals.correlationId)
	]);

	return {
		tenantId,
		currentUserId: locals.session.userId,
		origin: url.origin,
		members,
		invites
	};
};

export const actions: Actions = {
	invite: async ({ request, locals, url }) => {
		if (!locals.session?.tenantId || locals.session.role !== 'admin') {
			return fail(403, { error: 'Admin privileges required.' });
		}
		const formData = await request.formData();
		const email = String(formData.get('email') ?? '').trim();
		const roleRaw = String(formData.get('role') ?? 'member');
		const role = roleRaw === 'admin' ? 'admin' : 'member';

		const parsed = createInviteInputSchema.safeParse({ email, role });
		if (!parsed.success) {
			return fail(400, { error: parsed.error.issues[0]?.message ?? 'Invalid invite details.' });
		}

		try {
			const res = await createTenantInvite(
				locals.session.tenantId,
				parsed.data,
				locals.session.accessToken,
				locals.correlationId
			);
			const inviteLink = `${url.origin}/workspaces/join?token=${encodeURIComponent(res.token)}`;
			return {
				inviteLink,
				inviteToken: res.token,
				invitedEmail: res.invite.email
			};
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	revokeInvite: async ({ request, locals }) => {
		if (!locals.session?.tenantId || locals.session.role !== 'admin') {
			return fail(403, { error: 'Admin privileges required.' });
		}
		const formData = await request.formData();
		const inviteId = String(formData.get('inviteId') ?? '');
		if (!inviteId) return fail(400, { error: 'Invite ID required.' });

		try {
			await revokeTenantInvite(
				locals.session.tenantId,
				inviteId,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Invite revoked.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	updateRole: async ({ request, locals }) => {
		if (!locals.session?.tenantId || locals.session.role !== 'admin') {
			return fail(403, { error: 'Admin privileges required.' });
		}
		const formData = await request.formData();
		const userId = String(formData.get('userId') ?? '');
		const role = String(formData.get('role') ?? '') === 'admin' ? 'admin' : 'member';
		if (!userId) return fail(400, { error: 'User ID required.' });

		try {
			await updateTenantMemberRole(
				locals.session.tenantId,
				userId,
				role,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Member role updated.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	removeMember: async ({ request, locals }) => {
		if (!locals.session?.tenantId || locals.session.role !== 'admin') {
			return fail(403, { error: 'Admin privileges required.' });
		}
		const formData = await request.formData();
		const userId = String(formData.get('userId') ?? '');
		if (!userId) return fail(400, { error: 'User ID required.' });

		try {
			await removeTenantMember(
				locals.session.tenantId,
				userId,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Member removed.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
