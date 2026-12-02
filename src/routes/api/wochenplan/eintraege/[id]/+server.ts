import { error, type RequestEvent } from '@sveltejs/kit';
import { requirePlanMember } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import { findEntryPlan, getEntry, removeEntry, updateEntry } from '#lib/server/mealPlans.js';
import { MAX_TITLE_LENGTH } from '#lib/mealPlan.js';
import { isDay } from '#lib/week.js';

const memberOfEntry = async (event: RequestEvent, id: string) => {
	const planId = await findEntryPlan(getDb(), id);
	if (!planId) error(404, 'Diesen Eintrag gibt es nicht mehr.');
	return { planId, member: await requirePlanMember(event, planId) };
};

/** Moves an entry to another day or changes the text of a note or link */
export async function PATCH(event) {
	const { id } = event.params;
	const { planId, member } = await memberOfEntry(event, id);
	const body = await event.request.json().catch(() => null);
	if (body?.day !== undefined && !isDay(body.day)) error(400, 'Ungültiger Tag');
	const title =
		typeof body?.title === 'string' ? body.title.replace(/\s+/g, ' ').trim() : undefined;
	if (title !== undefined && (!title || title.length > MAX_TITLE_LENGTH)) {
		error(400, `Bitte 1 bis ${MAX_TITLE_LENGTH} Zeichen`);
	}

	const db = getDb();
	await updateEntry(db, id, { day: body?.day, title });
	return Response.json({ entry: await getEntry(db, planId, id, member.id) });
}

/** Removes an entry, it can be restored until the daily job deletes it */
export async function DELETE(event) {
	const { id } = event.params;
	await memberOfEntry(event, id);
	await removeEntry(getDb(), id);
	return new Response(null, { status: 204 });
}
