import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.session?.tenantId) {
		throw redirect(303, '/dashboard');
	}
	if (locals.session) {
		throw redirect(303, '/select-tenant');
	}
	throw redirect(303, '/login');
};
