import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.session) {
		throw redirect(303, '/login');
	}
	if (locals.session.tenantId) {
		throw redirect(303, '/dashboard');
	}
	return {
		email: locals.session.email ?? null
	};
};
