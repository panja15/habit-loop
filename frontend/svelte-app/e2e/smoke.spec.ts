import { expect, test } from '@playwright/test';

test.describe('HabitLoop frontend smoke & progressive enhancement', () => {
	test('health endpoint returns ok', async ({ request }) => {
		const res = await request.get('/health');
		expect(res.ok()).toBeTruthy();
		const body = await res.json();
		expect(body).toMatchObject({ status: 'ok', service: 'frontend' });
	});

	test('unauthenticated dashboard redirects to /login with redirectTo', async ({ page }) => {
		await page.goto('/dashboard');
		await expect(page).toHaveURL(/\/login\?redirectTo=%2Fdashboard/);
		await expect(page.getByRole('heading', { name: /Sign in to HabitLoop/i })).toBeVisible();
	});

	test('login page renders accessible form even with JavaScript disabled', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		await page.goto('/login');
		await expect(page.getByLabel('Email')).toBeVisible();
		await expect(page.getByLabel('Password')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
		await context.close();
	});
});
