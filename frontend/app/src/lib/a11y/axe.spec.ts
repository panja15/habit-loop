import { describe, expect, it } from 'vitest';
import axe from 'axe-core';

describe('axe-core accessibility baseline', () => {
	it('validates landmark, heading, and form labeling structure with zero violations', async () => {
		document.body.innerHTML = `
			<main id="main-content">
				<h1>HabitLoop Login</h1>
				<form method="POST" action="/login">
					<label for="email">Email</label>
					<input id="email" name="email" type="email" required />
					<label for="password">Password</label>
					<input id="password" name="password" type="password" required />
					<button type="submit">Sign in</button>
				</form>
			</main>
		`;

		const results = await axe.run(document.body);
		expect(results.violations).toEqual([]);
	});
});
