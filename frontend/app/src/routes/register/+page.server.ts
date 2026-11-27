import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { registerInputSchema } from '$lib/schemas/auth.schema';
import { registerUser } from '$lib/server/api/auth';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.session?.tenantId) {
		throw redirect(303, '/dashboard');
	}
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const formData = await request.formData();
		const email = String(formData.get('email') ?? '').trim();
		const password = String(formData.get('password') ?? '');
		const firstName = String(formData.get('firstName') ?? '').trim();
		const lastName = String(formData.get('lastName') ?? '').trim();
		const tenantName = String(formData.get('tenantName') ?? '').trim();

		const parsed = registerInputSchema.safeParse({
			email,
			password,
			firstName: firstName || undefined,
			lastName: lastName || undefined,
			tenantName: tenantName || undefined
		});

		if (!parsed.success) {
			return fail(400, {
				email,
				firstName,
				lastName,
				tenantName,
				error: parsed.error.issues[0]?.message ?? 'Please check the registration fields.'
			});
		}

		try {
			await registerUser(parsed.data, locals.correlationId);
			throw redirect(303, '/login');
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					email,
					firstName,
					lastName,
					tenantName,
					error: err.message
				});
			}
			throw err;
		}
	}
};
