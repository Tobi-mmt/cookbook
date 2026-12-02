import { error } from '@sveltejs/kit';
import { requirePlanMember } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import {
	fillLinkIngredients,
	getServings,
	isValidRange,
	isValidServings,
	listShoppingDishes,
	setServings
} from '#lib/server/shoppingList.js';

/** The dishes of some days for the dialog of the shopping list, see section 9 of the spec */
export async function GET(event) {
	const { searchParams } = event.url;
	const planId = searchParams.get('plan') ?? '';
	const from = searchParams.get('von');
	const to = searchParams.get('bis');
	const user = await requirePlanMember(event, planId);
	if (!isValidRange(from, to)) error(400, 'Ungültiger Zeitraum');

	const db = getDb();
	const range = { planId, from, to: to as string };
	await fillLinkIngredients(db, { ...range, userId: user.id });
	return Response.json(
		{ servings: await getServings(db, planId), dishes: await listShoppingDishes(db, range) },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
}

/** For how many people the shopping list is, the same for all members */
export async function PATCH(event) {
	const body = await event.request.json().catch(() => null);
	const planId = typeof body?.planId === 'string' ? body.planId : '';
	await requirePlanMember(event, planId);
	if (!isValidServings(body.servings)) error(400, 'Ungültige Anzahl Personen');
	await setServings(getDb(), planId, body.servings);
	return new Response(null, { status: 204 });
}
