import { error } from '@sveltejs/kit';
import { requirePlanMember } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import { findEntryPlan, getEntry, restoreEntry } from '#lib/server/mealPlans.js';

/** „Rückgängig“ after removing an entry */
export async function POST(event) {
	const { id } = event.params;
	const db = getDb();
	const planId = await findEntryPlan(db, id);
	if (!planId) error(404, 'Diesen Eintrag gibt es nicht mehr.');
	const member = await requirePlanMember(event, planId);
	await restoreEntry(db, id);
	return Response.json({ entry: await getEntry(db, planId, id, member.id) });
}
