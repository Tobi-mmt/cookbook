import { eq } from 'drizzle-orm';
import { describe, expect, test, vi } from 'vitest';
import { mealPlanEntries, recipes } from './db/schema';
import { addEntry, createPlan } from './mealPlans';
import { saveRecipe } from './recipes';
import {
	buildShoppingList,
	fillLinkIngredients,
	getServings,
	listShoppingDishes,
	setServings
} from './shoppingList';
import { hasTestDatabase, useTestDatabase } from './testing/db';
import { createTestCookbook, createTestUser, testInput } from './testing/fixtures';

vi.mock('./recipeImport/fetchResource', () => ({
	fetchImage: vi.fn(),
	fetchPage: vi.fn(
		async () => `<script type="application/ld+json">{"@type":"Recipe","name":"Ofengemüse",
			"recipeYield":"2 Portionen","recipeIngredient":["1 Zucchini","2 EL Olivenöl"]}</script>`
	)
}));

describe.skipIf(!hasTestDatabase)('shopping list', () => {
	const handle = useTestDatabase();

	test('adds up the ingredients of recipes and links for the number of people', async () => {
		const { db } = handle;
		const user = await createTestUser(db);
		const cookbook = await createTestCookbook(db, user.id);
		await saveRecipe(
			db,
			'shop-dal',
			{
				...testInput('Dal'),
				portion: 2,
				ingredients: [
					{ clientId: 's', kind: 'section', name: 'Für den Dal', quantity: null, unit: null },
					{ clientId: 'a', kind: 'ingredient', name: 'Linsen', quantity: 200, unit: 'g' },
					{ clientId: 'b', kind: 'ingredient', name: 'Zwiebel', quantity: 1, unit: null },
					{ clientId: 'c', kind: 'ingredient', name: 'Salz', quantity: null, unit: null }
				],
				steps: [{ kind: 'step', text: 'Kochen', links: [] }]
			},
			{ cookbookId: cookbook.id, userId: user.id }
		);
		await saveRecipe(
			db,
			'shop-cake',
			{
				...testInput('Apfelkuchen'),
				portion: 1,
				portionUnit: 'Kuchen',
				ingredients: [
					{ clientId: 'a', kind: 'ingredient', name: 'Mehl', quantity: 250, unit: 'g' }
				],
				steps: [{ kind: 'step', text: 'Backen', links: [] }]
			},
			{ cookbookId: cookbook.id, userId: user.id }
		);
		await saveRecipe(db, 'shop-gone', testInput('Weg'), {
			cookbookId: cookbook.id,
			userId: user.id
		});
		await db.update(recipes).set({ deletedAt: new Date() }).where(eq(recipes.id, 'shop-gone'));

		const planId = await createPlan(db, user.id);
		expect(await getServings(db, planId)).toBe(2);
		await setServings(db, planId, 4);
		const add = (day: string, entry: Partial<Parameters<typeof addEntry>[1]>) =>
			addEntry(db, { planId, day, kind: 'note', title: '', createdBy: user.id, ...entry });
		await add('2026-12-02', { kind: 'recipe', recipeId: 'shop-dal', title: 'Dal' });
		const cake = await add('2026-12-03', {
			kind: 'recipe',
			recipeId: 'shop-cake',
			title: 'Apfelkuchen'
		});
		await add('2026-12-03', {
			kind: 'link',
			title: 'Linsensuppe',
			url: 'https://www.example.com/suppe',
			ingredients: { yield: '4 Portionen', items: ['400 g rote Linsen', '400 g Linsen', 'Salz'] }
		});
		await add('2026-12-04', { kind: 'note', title: 'Reste' });
		await add('2026-12-04', { kind: 'recipe', recipeId: 'shop-gone', title: 'Weg' });
		await add('2026-12-05', {
			kind: 'link',
			title: 'Ofengemüse',
			url: 'https://www.example.com/ofen',
			ingredients: null
		});
		await add('2026-12-08', { kind: 'recipe', recipeId: 'shop-dal', title: 'Dal' });

		const range = { planId, from: '2026-12-02', to: '2026-12-06' };
		expect(
			(await listShoppingDishes(db, range)).map(({ title, ingredientCount }) => [
				title,
				ingredientCount
			])
		).toEqual([
			['Dal', 3],
			['Apfelkuchen', 1],
			['Linsensuppe', 3],
			['Reste', 0],
			['Weg', 0],
			['Ofengemüse', 0]
		]);

		await fillLinkIngredients(db, { ...range, userId: user.id });
		const [ofen] = await db
			.select({ ingredients: mealPlanEntries.ingredients })
			.from(mealPlanEntries)
			.where(eq(mealPlanEntries.title, 'Ofengemüse'));
		expect(ofen.ingredients).toEqual({
			yield: '2 Portionen',
			items: ['1 Zucchini', '2 EL Olivenöl']
		});

		const list = await buildShoppingList(db, { ...range, servings: 4, without: [] });
		expect(list.dishes.map(({ title }) => title)).toEqual([
			'Dal',
			'Apfelkuchen',
			'Linsensuppe',
			'Ofengemüse'
		]);
		expect(list.ingredients).toEqual([
			'800 g Linsen',
			'2 Zwiebel',
			'Salz',
			'250 g Mehl',
			'400 g rote Linsen',
			'2 Zucchini',
			'4 EL Olivenöl'
		]);

		const withoutCake = await buildShoppingList(db, { ...range, servings: 2, without: [cake] });
		expect(withoutCake.ingredients).not.toContain('250 g Mehl');
		expect(withoutCake.ingredients[0]).toBe('400 g Linsen');
	});
});
