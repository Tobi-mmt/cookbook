import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { deleteAccount } from './accounts';
import { mealPlanEntries, mealPlans, recipes } from './db/schema';
import {
	addEntry,
	createPlan,
	ensurePlan,
	exportPlans,
	joinPlan,
	leavePlan,
	listDayTitles,
	listEntries,
	listPlans,
	purgeRemovedEntries,
	removeEntry,
	restoreEntry,
	updateEntry
} from './mealPlans';
import { findPlanInvitation, inviteToPlan, revokePlanInvitation } from './planInvitations';
import { saveRecipe } from './recipes';
import type { Storage } from './storage';
import { hasTestDatabase, useTestDatabase } from './testing/db';
import { createTestCookbook, createTestUser, testInput } from './testing/fixtures';

const noStorage = { deleteFiles: async () => {} } as unknown as Storage;

describe.skipIf(!hasTestDatabase)('week planner', () => {
	const handle = useTestDatabase();

	test('creates a plan with the first entry and lists the entries of a week in order', async () => {
		const { db } = handle;
		const user = await createTestUser(db);
		expect(await listPlans(db, user.id)).toEqual([]);

		const planId = await ensurePlan(db, user.id);
		expect(await ensurePlan(db, user.id)).toBe(planId);
		await addEntry(db, {
			planId,
			day: '2026-12-02',
			kind: 'note',
			title: 'Reste',
			createdBy: user.id
		});
		await addEntry(db, {
			planId,
			day: '2026-12-02',
			kind: 'link',
			title: 'Pasta alla Norma',
			url: 'https://www.example.com/norma',
			imageUrl: 'https://www.example.com/norma.jpg',
			createdBy: user.id
		});
		await addEntry(db, {
			planId,
			day: '2026-12-08',
			kind: 'note',
			title: 'Später',
			createdBy: user.id
		});

		const entries = await listEntries(db, {
			planId,
			from: '2026-11-30',
			to: '2026-12-06',
			viewerId: user.id
		});
		expect(entries.map(({ title }) => title)).toEqual(['Reste', 'Pasta alla Norma']);
		expect(entries[1]).toMatchObject({
			kind: 'link',
			href: 'https://www.example.com/norma',
			detail: 'example.com'
		});
		expect(entries[1].image?.src).toMatch(/^\/api\/wochenplan\/bild\?u=.+&s=.+/);
		expect((await listPlans(db, user.id))[0]).toMatchObject({ id: planId, label: 'Mein Plan' });
	});

	test('shows the current state of recipes and marks gone ones', async () => {
		const { db } = handle;
		const [user, other] = [await createTestUser(db), await createTestUser(db)];
		const own = await createTestCookbook(db, user.id);
		const foreign = await createTestCookbook(db, other.id, 'Anderes');
		await saveRecipe(db, 'plan-own', testInput('Dal'), { cookbookId: own.id, userId: user.id });
		await saveRecipe(db, 'plan-foreign', testInput('Curry'), {
			cookbookId: foreign.id,
			userId: other.id
		});
		const planId = await createPlan(db, user.id);
		for (const recipeId of ['plan-own', 'plan-foreign']) {
			await addEntry(db, {
				planId,
				day: '2026-12-03',
				kind: 'recipe',
				recipeId,
				title: 'beim Eintragen',
				createdBy: user.id
			});
		}
		await db.update(recipes).set({ title: 'Linsen-Dal' }).where(eq(recipes.id, 'plan-own'));

		let entries = await listEntries(db, {
			planId,
			from: '2026-12-03',
			to: '2026-12-03',
			viewerId: user.id
		});
		expect(entries[0]).toMatchObject({
			title: 'Linsen-Dal',
			href: '/rezept/plan-own/Linsen-Dal',
			detail: 'Mein Kochbuch',
			available: true
		});
		expect(entries[1]).toMatchObject({ title: 'Curry', detail: `von @${other.username}` });

		await db.update(recipes).set({ deletedAt: new Date() }).where(eq(recipes.id, 'plan-foreign'));
		entries = await listEntries(db, {
			planId,
			from: '2026-12-03',
			to: '2026-12-03',
			viewerId: user.id
		});
		expect(entries[1]).toMatchObject({ title: 'beim Eintragen', href: null, available: false });
	});

	test('moves, removes, restores and finally purges entries', async () => {
		const { db } = handle;
		const user = await createTestUser(db);
		const planId = await createPlan(db, user.id);
		const first = await addEntry(db, {
			planId,
			day: '2026-12-01',
			kind: 'note',
			title: 'A',
			createdBy: user.id
		});
		await addEntry(db, { planId, day: '2026-12-02', kind: 'note', title: 'B', createdBy: user.id });
		await updateEntry(db, first, { day: '2026-12-02', title: 'A2' });
		const week = () =>
			listEntries(db, { planId, from: '2026-11-30', to: '2026-12-06', viewerId: user.id });
		expect((await week()).map(({ day, title }) => `${day} ${title}`)).toEqual([
			'2026-12-02 B',
			'2026-12-02 A2'
		]);

		await removeEntry(db, first);
		expect((await week()).map(({ title }) => title)).toEqual(['B']);
		await restoreEntry(db, first);
		expect(await week()).toHaveLength(2);

		await removeEntry(db, first);
		expect(await purgeRemovedEntries(db, new Date())).toBe(0);
		await purgeRemovedEntries(db, new Date(Date.now() + 25 * 60 * 60 * 1000));
		expect(
			await db.query.mealPlanEntries.findFirst({ where: eq(mealPlanEntries.id, first) })
		).toBeUndefined();
	});

	test('shares a plan by invitation, members leave and the owner role moves on', async () => {
		const { db } = handle;
		const [owner, guest] = [await createTestUser(db), await createTestUser(db)];
		const planId = await createPlan(db, owner.id);
		const link = await inviteToPlan(db, {
			origin: 'https://example.com',
			planId,
			inviter: { id: owner.id, name: owner.name }
		});
		const token = link.split('/').pop()!;
		const found = await findPlanInvitation(db, token);
		expect(found).toMatchObject({ planId, ownerUsername: owner.username, usable: true });

		await joinPlan(db, planId, guest.id);
		expect((await listPlans(db, guest.id))[0]).toMatchObject({
			id: planId,
			role: 'editor',
			label: `Plan von @${owner.username}`
		});
		await addEntry(db, {
			planId,
			day: '2026-12-05',
			kind: 'note',
			title: 'Pizza',
			createdBy: guest.id
		});
		expect(await listDayTitles(db, owner.id, '2026-12-05')).toEqual(['Pizza']);

		await leavePlan(db, planId, owner.id);
		expect((await listPlans(db, guest.id))[0]).toMatchObject({ role: 'owner', label: 'Mein Plan' });
		expect(await listPlans(db, owner.id)).toEqual([]);

		const [invitation] = await db.query.mealPlanInvitations.findMany();
		await revokePlanInvitation(db, planId, invitation.id);
		expect((await findPlanInvitation(db, token))?.usable).toBe(false);

		await leavePlan(db, planId, guest.id);
		expect(await db.query.mealPlans.findFirst({ where: eq(mealPlans.id, planId) })).toBeUndefined();
	});

	test('deleting an account keeps shared plans and exports the own ones', async () => {
		const { db } = handle;
		const [leaving, staying] = [await createTestUser(db), await createTestUser(db)];
		const alone = await createPlan(db, leaving.id);
		const shared = await createPlan(db, leaving.id);
		await joinPlan(db, shared, staying.id);
		await addEntry(db, {
			planId: shared,
			day: '2026-12-04',
			kind: 'note',
			title: 'Suppe',
			createdBy: leaving.id
		});

		const exported = await exportPlans(db, leaving.id);
		expect(exported).toHaveLength(2);
		expect(exported.flatMap(({ entries }) => entries.map(({ title }) => title))).toEqual(['Suppe']);

		await deleteAccount(db, noStorage, leaving.id);
		expect(await db.query.mealPlans.findFirst({ where: eq(mealPlans.id, alone) })).toBeUndefined();
		expect((await listPlans(db, staying.id))[0]).toMatchObject({ id: shared, role: 'owner' });
		expect(await listDayTitles(db, staying.id, '2026-12-04')).toEqual(['Suppe']);
	});
});
