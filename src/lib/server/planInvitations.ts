import { randomBytes } from 'node:crypto';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from './db/client';
import { mealPlanInvitations, mealPlans, users } from './db/schema';
import { createId } from './ids';
import { VALID_DAYS, hashToken } from './invitations';
import { renderMail, sendMail } from './mail';
import { SITE_NAME } from '../site';

/** Same rules as for cookbooks: several uses, 7 days, revocable, see `invitations.ts` */
export const findPlanInvitation = async (db: Database, token: string) => {
	const [row] = await db
		.select({ invitation: mealPlanInvitations, ownerUsername: users.username })
		.from(mealPlanInvitations)
		.innerJoin(mealPlans, eq(mealPlans.id, mealPlanInvitations.planId))
		.innerJoin(users, eq(users.id, mealPlans.ownerId))
		.where(eq(mealPlanInvitations.tokenHash, hashToken(token)));
	if (!row) return null;
	const usable = !row.invitation.revokedAt && row.invitation.expiresAt > new Date();
	return { planId: row.invitation.planId, ownerUsername: row.ownerUsername ?? '', usable };
};

export const listOpenPlanInvitations = (db: Database, planId: string) =>
	db
		.select({
			id: mealPlanInvitations.id,
			email: mealPlanInvitations.email,
			expiresAt: mealPlanInvitations.expiresAt
		})
		.from(mealPlanInvitations)
		.where(
			and(
				eq(mealPlanInvitations.planId, planId),
				isNull(mealPlanInvitations.revokedAt),
				gt(mealPlanInvitations.expiresAt, new Date())
			)
		)
		.orderBy(desc(mealPlanInvitations.createdAt));

export const revokePlanInvitation = (db: Database, planId: string, id: string) =>
	db
		.update(mealPlanInvitations)
		.set({ revokedAt: new Date() })
		.where(and(eq(mealPlanInvitations.id, id), eq(mealPlanInvitations.planId, planId)));

/** Creates a link to join a week planner and, with an address, sends it by mail */
export const inviteToPlan = async (
	db: Database,
	{
		origin,
		planId,
		inviter,
		email
	}: { origin: string; planId: string; inviter: { id: string; name: string }; email?: string }
) => {
	const token = randomBytes(24).toString('base64url');
	await db.insert(mealPlanInvitations).values({
		id: createId(),
		planId,
		tokenHash: hashToken(token),
		email: email || null,
		createdBy: inviter.id,
		expiresAt: new Date(Date.now() + VALID_DAYS * 24 * 60 * 60 * 1000)
	});
	const link = `${origin}/einladung/${token}`;
	if (email) {
		await sendMail(
			db,
			email,
			renderMail({
				subject: `${inviter.name} lädt dich in einen Wochenplan der ${SITE_NAME} ein`,
				paragraphs: [
					'Hallo,',
					`${inviter.name} lädt dich ein, gemeinsam zu planen, was es in der Woche zu essen gibt. Der Link ist 7 Tage gültig.`,
					`Der Wochenplan ist nur für euch sichtbar. Für ein Konto bei der ${SITE_NAME} brauchst du nur deine E-Mail-Adresse.`
				],
				button: { label: 'Einladung ansehen', url: link }
			}),
			{ kind: 'invitation' }
		);
	}
	return link;
};
