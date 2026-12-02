import { error } from '@sveltejs/kit';
import { requirePlanMember, requireUser } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import { addEntry, ensurePlan, getEntry } from '#lib/server/mealPlans.js';
import { resolveEntryContent } from '#lib/server/planEntryInput.js';
import { hitRateLimit } from '#lib/server/rateLimit.js';
import { isDay } from '#lib/week.js';

/** Plans a recipe, a link or a note on a day, the first entry creates the plan */
export async function POST(event) {
	const user = await requireUser(event);
	const body = await event.request.json().catch(() => null);
	if (!isDay(body?.day)) error(400, 'Ungültiger Tag');

	const db = getDb();
	if (!(await hitRateLimit(db, `plan-entry:${user.id}`, 300, 60 * 60))) {
		error(429, 'Zu viele Einträge in kurzer Zeit. Versuche es später noch einmal.');
	}
	const planId =
		typeof body.planId === 'string' && body.planId
			? (await requirePlanMember(event, body.planId), body.planId)
			: await ensurePlan(db, user.id);

	const content = await resolveEntryContent(db, {
		userId: user.id,
		origin: event.url.origin,
		recipeId: body.recipeId,
		text: body.text
	});
	if (typeof content === 'string') error(400, content);

	const id = await addEntry(db, { ...content, planId, day: body.day, createdBy: user.id });
	return Response.json({ planId, entry: await getEntry(db, planId, id, user.id) });
}
