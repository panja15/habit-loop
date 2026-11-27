import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	return {
		correlationId: locals.correlationId,
		session: locals.session
			? {
					userId: locals.session.userId,
					email: locals.session.email,
					tenantId: locals.session.tenantId,
					role: locals.session.role,
					tenants: locals.session.tenants
				}
			: null
	};
};
