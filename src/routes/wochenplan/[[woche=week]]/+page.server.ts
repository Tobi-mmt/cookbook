import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { requirePlanMember, requirePlanOwner, requireUser } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import { deletePlan, leavePlan, listEntries, listPlans } from '#lib/server/mealPlans.js';
import {
	inviteToPlan,
	listOpenPlanInvitations,
	revokePlanInvitation
} from '#lib/server/planInvitations.js';
import {
	addDays,
	formatWeekParam,
	mondayOf,
	parseWeekParam,
	today,
	weekOf,
	weekStart
} from '#lib/week.js';

/** Always rendered per person, never cached: the planner is private */
export async function load(event) {
	const session = await event.locals.getSession();
	if (!session) return { signedIn: false as const };
	const user = await requireUser(event);

	const day = today();
	const week = event.params.woche ? parseWeekParam(event.params.woche) : weekOf(day);
	if (!week) error(404, 'Diese Woche gibt es nicht');
	const start = weekStart(week);

	const db = getDb();
	const plans = await listPlans(db, user.id);
	const wanted = event.url.searchParams.get('plan');
	const plan = plans.find(({ id }) => id === wanted) ?? plans[0] ?? null;
	const [entries, invitations] = plan
		? await Promise.all([
				listEntries(db, { planId: plan.id, from: start, to: addDays(start, 6), viewerId: user.id }),
				listOpenPlanInvitations(db, plan.id)
			])
		: [[], []];

	return {
		signedIn: true as const,
		me: { id: user.id },
		plans,
		plan,
		invitations,
		entries,
		today: day,
		week: {
			start,
			param: formatWeekParam(week),
			previous: formatWeekParam(weekOf(addDays(start, -7))),
			next: formatWeekParam(weekOf(addDays(start, 7))),
			isCurrent: start === mondayOf(day)
		}
	};
}

const planOf = async (event: RequestEvent) =>
	String((await event.request.formData()).get('planId') ?? '');

export const actions = {
	invite: async (event) => {
		const form = await event.request.formData();
		const planId = String(form.get('planId') ?? '');
		const member = await requirePlanMember(event, planId);
		const email = String(form.get('email') ?? '').trim();
		if (email && !z.email().safeParse(email).success) {
			return fail(400, { error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
		}
		const link = await inviteToPlan(getDb(), {
			origin: event.url.origin,
			planId,
			inviter: member,
			email: email || undefined
		});
		return { link, sentTo: email || null };
	},

	revoke: async (event) => {
		const form = await event.request.formData();
		const planId = String(form.get('planId') ?? '');
		await requirePlanMember(event, planId);
		await revokePlanInvitation(getDb(), planId, String(form.get('id') ?? ''));
		return { revoked: true };
	},

	remove: async (event) => {
		const form = await event.request.formData();
		const planId = String(form.get('planId') ?? '');
		const owner = await requirePlanOwner(event, planId);
		const userId = String(form.get('userId') ?? '');
		if (userId === owner.id) return fail(400, { error: 'Du kannst dich nicht selbst entfernen.' });
		await leavePlan(getDb(), planId, userId);
		return { removed: true };
	},

	leave: async (event) => {
		const planId = await planOf(event);
		const member = await requirePlanMember(event, planId);
		await leavePlan(getDb(), planId, member.id);
		redirect(303, '/wochenplan');
	},

	delete: async (event) => {
		const planId = await planOf(event);
		await requirePlanOwner(event, planId);
		await deletePlan(getDb(), planId);
		redirect(303, '/wochenplan');
	}
};
