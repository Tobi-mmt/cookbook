import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/context.js';
import {
	bringImportUrl,
	buildShoppingList,
	readShoppingListParams
} from '#lib/server/shoppingList.js';
import { formatDayRange, weekOf } from '#lib/week.js';

/**
 * The shopping list of some days of a week planner, which Bring! loads to import it. Without
 * login, but only with a signed address that is valid for 7 days, see section 9 of the spec.
 */
export async function load({ url, setHeaders }) {
	setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' });
	const params = readShoppingListParams(url.searchParams);
	if (!params) error(404, 'Dieser Link zur Einkaufsliste ist abgelaufen.');

	const list = await buildShoppingList(getDb(), params);
	return {
		title: `Einkaufsliste KW ${weekOf(params.from).week}`,
		days: formatDayRange(params.from, params.to),
		servings: params.servings,
		dishes: list.dishes,
		ingredients: list.ingredients,
		image: list.image ? new URL(list.image, url.origin).href : null,
		bringUrl: bringImportUrl(url.href, params.servings)
	};
}
