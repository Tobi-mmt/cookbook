import { error, redirect } from '@sveltejs/kit';
import { requirePlanMember } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import {
	BRING_ORIGIN,
	bringImportUrl,
	getServings,
	isValidRange,
	isValidServings,
	setServings,
	shoppingListPath
} from '#lib/server/shoppingList.js';

/**
 * Signs the shopping list of some days only when it is sent, so that Bring! gets the current
 * state: `ziel=bring` leads to the import of Bring!, `ziel=liste` to the list itself.
 */
export async function GET(event) {
	const { searchParams } = event.url;
	const planId = searchParams.get('plan') ?? '';
	const from = searchParams.get('von');
	const to = searchParams.get('bis');
	await requirePlanMember(event, planId);
	if (!isValidRange(from, to)) error(400, 'Ungültiger Zeitraum');

	// the number from the dialog, saved in case the dialog could not save it yet
	const db = getDb();
	const wanted = Number(searchParams.get('personen'));
	if (isValidServings(wanted)) await setServings(db, planId, wanted);
	const servings = isValidServings(wanted) ? wanted : ((await getServings(db, planId)) ?? 2);
	const path = shoppingListPath({
		planId,
		from,
		to: to as string,
		servings,
		without: (searchParams.get('ohne') ?? '').split(',').filter(Boolean).slice(0, 100)
	});
	if (searchParams.get('ziel') === 'liste') redirect(303, path);
	redirect(303, bringImportUrl(`${event.url.origin}${path}`, servings), {
		external: [BRING_ORIGIN]
	});
}
