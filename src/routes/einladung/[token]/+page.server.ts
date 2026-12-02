import { error, redirect } from '@sveltejs/kit';
import { affectedPaths } from '#lib/server/affectedPaths.js';
import { requireUser } from '#lib/server/auth/guards.js';
import { getDb } from '#lib/server/context.js';
import { getEditorRole } from '#lib/server/cookbooks.js';
import { acceptInvitation, findInvitation } from '#lib/server/invitations.js';
import { getPlanRole, joinPlan } from '#lib/server/mealPlans.js';
import { findPlanInvitation } from '#lib/server/planInvitations.js';
import { revalidate } from '#lib/server/revalidate.js';

const planUrl = (planId: string) => `/wochenplan?plan=${planId}`;

/** One address for invitations into cookbooks and into week planners */
export async function load({ params, locals }) {
	const db = getDb();
	const session = await locals.getSession();
	const found = await findInvitation(db, params.token);
	if (found) {
		const cookbookUrl = `/@${found.ownerUsername}/${found.cookbook.slug}`;
		if (session && (await getEditorRole(db, found.cookbook.id, session.user.id))) {
			redirect(303, cookbookUrl);
		}
		return {
			usable: found.usable,
			signedIn: Boolean(session),
			target: {
				kind: 'cookbook' as const,
				name: found.cookbook.name,
				ownerUsername: found.ownerUsername
			}
		};
	}

	const plan = await findPlanInvitation(db, params.token);
	if (!plan) error(404, 'Diese Einladung gibt es nicht');
	if (session && (await getPlanRole(db, plan.planId, session.user.id))) {
		redirect(303, planUrl(plan.planId));
	}
	return {
		usable: plan.usable,
		signedIn: Boolean(session),
		target: { kind: 'plan' as const, name: 'Wochenplan', ownerUsername: plan.ownerUsername }
	};
}

export const actions = {
	default: async (event) => {
		const user = await requireUser(event);
		const db = getDb();
		const found = await findInvitation(db, event.params.token);
		if (found) {
			if (!found.usable) error(410, 'Diese Einladung ist abgelaufen oder wurde widerrufen');
			await acceptInvitation(db, found.cookbook.id, user.id);
			await revalidate(
				event.url.origin,
				await affectedPaths(db, { cookbookIds: [found.cookbook.id] })
			);
			redirect(303, `/@${found.ownerUsername}/${found.cookbook.slug}`);
		}

		const plan = await findPlanInvitation(db, event.params.token);
		if (!plan?.usable) error(410, 'Diese Einladung ist abgelaufen oder wurde widerrufen');
		await joinPlan(db, plan.planId, user.id);
		redirect(303, planUrl(plan.planId));
	}
};
