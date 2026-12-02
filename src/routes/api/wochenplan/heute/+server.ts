import { getDb } from '#lib/server/context.js';
import { listDayTitles } from '#lib/server/mealPlans.js';
import { isDay } from '#lib/week.js';

/** What is planned for today, for the line on the cached home page; the day comes from the browser */
export async function GET({ locals, url }) {
	const session = await locals.getSession();
	const day = url.searchParams.get('datum');
	const titles =
		session?.user.username && isDay(day) ? await listDayTitles(getDb(), session.user.id, day) : [];
	return Response.json({ titles }, { headers: { 'cache-control': 'private, no-store' } });
}
