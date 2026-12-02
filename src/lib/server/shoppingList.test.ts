import { describe, expect, test } from 'vitest';
import {
	bringImportUrl,
	combineIngredients,
	isValidRange,
	readShoppingListParams,
	servingsOfYield,
	shoppingListPath,
	type Amount
} from './shoppingList';

const amount = (quantity: number | null, unit: string | null, name: string): Amount => ({
	quantity,
	unit,
	name
});

describe('shopping list', () => {
	test('adds up the same ingredient in the same unit', () => {
		expect(
			combineIngredients(
				[
					{
						servings: null,
						ingredients: [amount(2, null, 'Zwiebel'), amount(1, 'Zehe', 'Knoblauch')]
					},
					{
						servings: null,
						ingredients: [amount(1, null, 'zwiebel'), amount(2, 'Zehen', 'Knoblauch')]
					}
				],
				2
			)
		).toEqual(['3 Zwiebel', '3 Zehen Knoblauch']);
	});

	test('adds up singular and plural, but keeps short words apart', () => {
		expect(
			combineIngredients(
				[
					{
						servings: null,
						ingredients: [
							amount(1, null, 'Zwiebel'),
							amount(1, null, 'Tomate'),
							amount(1, null, 'Ei'),
							amount(200, 'g', 'Linsen')
						]
					},
					{
						servings: null,
						ingredients: [
							amount(2, null, 'Zwiebeln'),
							amount(3, null, 'Tomaten'),
							amount(1, null, 'Eis'),
							amount(100, 'g', 'Linse')
						]
					}
				],
				2
			)
		).toEqual(['3 Zwiebeln', '4 Tomaten', '1 Ei', '300 g Linsen', '1 Eis']);
	});

	test('converts metric units', () => {
		expect(
			combineIngredients(
				[
					{ servings: null, ingredients: [amount(800, 'g', 'Mehl'), amount(0.5, 'l', 'Milch')] },
					{ servings: null, ingredients: [amount(0.45, 'kg', 'Mehl'), amount(200, 'ml', 'Milch')] }
				],
				2
			)
		).toEqual(['1,25 kg Mehl', '700 ml Milch']);
	});

	test('scales dishes counted in servings to the number of people', () => {
		expect(
			combineIngredients(
				[
					{ servings: 4, ingredients: [amount(400, 'g', 'Linsen'), amount(3, null, 'Eier')] },
					{ servings: null, ingredients: [amount(250, 'g', 'Butter')] }
				],
				2
			)
		).toEqual(['200 g Linsen', '1,5 Eier', '250 g Butter']);
	});

	test('keeps ingredients without quantity once, unless they also come with one', () => {
		expect(
			combineIngredients(
				[
					{
						servings: null,
						ingredients: [amount(null, null, 'Salz'), amount(null, null, 'Pfeffer')]
					},
					{ servings: null, ingredients: [amount(null, null, 'Salz'), amount(1, 'TL', 'Pfeffer')] }
				],
				2
			)
		).toEqual(['Salz', '1 TL Pfeffer']);
	});

	test('keeps units that cannot be converted apart', () => {
		expect(
			combineIngredients(
				[
					{
						servings: null,
						ingredients: [amount(1, 'Bund', 'Petersilie'), amount(2, 'EL', 'Petersilie')]
					}
				],
				2
			)
		).toEqual(['1 Bund Petersilie', '2 EL Petersilie']);
	});

	test('reads servings from the yield of a linked recipe', () => {
		expect(servingsOfYield('4 Portionen')).toBe(4);
		expect(servingsOfYield('Für 6 Personen')).toBe(6);
		expect(servingsOfYield('4 servings')).toBe(4);
		expect(servingsOfYield('1 Kuchen')).toBeNull();
		expect(servingsOfYield('12 Muffins')).toBeNull();
		expect(servingsOfYield(null)).toBeNull();
	});

	test('allows at most one week', () => {
		expect(isValidRange('2026-12-02', '2026-12-06')).toBe(true);
		expect(isValidRange('2026-11-30', '2026-12-06')).toBe(true);
		expect(isValidRange('2026-11-30', '2026-12-07')).toBe(false);
		expect(isValidRange('2026-12-06', '2026-12-02')).toBe(false);
		expect(isValidRange('heute', '2026-12-02')).toBe(false);
	});

	test('signs the address of a list for seven days', () => {
		const now = new Date('2026-12-02T10:00:00Z');
		const params = {
			planId: 'plan1',
			from: '2026-12-02',
			to: '2026-12-06',
			servings: 3,
			without: ['a', 'b']
		};
		const search = new URL(shoppingListPath(params, now), 'https://kochbuchbande.de').searchParams;
		expect(readShoppingListParams(search, now)).toEqual(params);
		expect(readShoppingListParams(search, new Date('2026-12-09T09:59:00Z'))).toEqual(params);
		expect(readShoppingListParams(search, new Date('2026-12-09T10:01:00Z'))).toBeNull();

		for (const [key, value] of [
			['personen', '4'],
			['ohne', 'a'],
			['bis', '2026-12-05'],
			['plan', 'plan2'],
			['s', 'x'.repeat(22)]
		]) {
			const changed = new URLSearchParams(search);
			changed.set(key, value);
			expect(readShoppingListParams(changed, now), key).toBeNull();
		}
	});

	test('sends the list to the import of Bring!', () => {
		const url = new URL(bringImportUrl('https://kochbuchbande.de/einkaufsliste?s=1', 2));
		expect(url.origin + url.pathname).toBe('https://api.getbring.com/rest/bringrecipes/deeplink');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			url: 'https://kochbuchbande.de/einkaufsliste?s=1',
			source: 'web',
			baseQuantity: '2',
			requestedQuantity: '2'
		});
	});
});
