import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Database } from './db/client';
import {
	categories,
	cookbookEditors,
	cookbooks,
	mealPlanEntries,
	mealPlanMembers,
	mealPlans,
	recipes,
	users
} from './db/schema';
import { createId } from './ids';
import { isVisible } from './recipes';
import { previewImagePath } from './linkPreview';
import { slugerize } from '../slugerize';
import {
	domainOf,
	type LinkIngredients,
	type PlanEntry,
	type PlanEntryKind,
	type PlanMember,
	type PlanSummary
} from '../mealPlan';

export type PlanRole = 'owner' | 'editor';

/** The plans of a person, the one joined last first: after accepting an invitation it opens */
export const listPlans = async (db: Database, userId: string): Promise<PlanSummary[]> => {
	const own = await db
		.select({ planId: mealPlanMembers.planId, role: mealPlanMembers.role })
		.from(mealPlanMembers)
		.where(eq(mealPlanMembers.userId, userId))
		.orderBy(desc(mealPlanMembers.joinedAt));
	if (!own.length) return [];
	const members = await db
		.select({
			planId: mealPlanMembers.planId,
			userId: mealPlanMembers.userId,
			username: users.username,
			name: users.name,
			role: mealPlanMembers.role
		})
		.from(mealPlanMembers)
		.innerJoin(users, eq(users.id, mealPlanMembers.userId))
		.where(
			inArray(
				mealPlanMembers.planId,
				own.map(({ planId }) => planId)
			)
		)
		.orderBy(asc(mealPlanMembers.joinedAt));
	return own.map(({ planId, role }) => {
		const planMembers: PlanMember[] = members
			.filter((member) => member.planId === planId)
			.map(({ userId, username, name, role }) => ({ userId, username, name, role }));
		const owner = planMembers.find((member) => member.role === 'owner');
		return {
			id: planId,
			role,
			label: role === 'owner' || !owner?.username ? 'Mein Plan' : `Plan von @${owner.username}`,
			members: planMembers
		};
	});
};

export const getPlanRole = async (
	db: Database,
	planId: string,
	userId: string
): Promise<PlanRole | null> =>
	(
		await db.query.mealPlanMembers.findFirst({
			where: and(eq(mealPlanMembers.planId, planId), eq(mealPlanMembers.userId, userId)),
			columns: { role: true }
		})
	)?.role ?? null;

export const createPlan = (db: Database, userId: string) =>
	db.transaction(async (tx) => {
		const id = createId();
		await tx.insert(mealPlans).values({ id, ownerId: userId });
		await tx.insert(mealPlanMembers).values({ planId: id, userId, role: 'owner' });
		return id;
	});

/** A recipe that may be planned: visible to everybody, not deleted or hidden */
export const findVisibleRecipe = async (db: Database, id: string) =>
	(
		await db
			.select({ id: recipes.id, title: recipes.title })
			.from(recipes)
			.innerJoin(cookbooks, eq(cookbooks.id, recipes.cookbookId))
			.where(and(eq(recipes.id, id), isVisible))
	)[0] ?? null;

/** Plans are created with their first entry, see the spec */
export const ensurePlan = async (db: Database, userId: string) =>
	(await listPlans(db, userId))[0]?.id ?? (await createPlan(db, userId));

const authors = alias(users, 'plan_recipe_authors');

export const recipeAvailable = sql<boolean>`(${recipes.id} is not null
	and ${recipes.deletedAt} is null and ${recipes.hiddenAt} is null
	and ${cookbooks.deletedAt} is null and ${cookbooks.hiddenAt} is null)`;

/** The entries of some days, with the current state of their recipes */
export const listEntries = async (
	db: Database,
	{ planId, from, to, viewerId }: { planId: string; from: string; to: string; viewerId: string }
): Promise<PlanEntry[]> => {
	const rows = await db
		.select({
			entry: mealPlanEntries,
			recipe: {
				id: recipes.id,
				title: recipes.title,
				image: recipes.image,
				cookbookId: recipes.cookbookId
			},
			cookbookName: cookbooks.name,
			categoryColor: categories.color,
			authorUsername: authors.username,
			available: recipeAvailable
		})
		.from(mealPlanEntries)
		.leftJoin(recipes, eq(recipes.id, mealPlanEntries.recipeId))
		.leftJoin(cookbooks, eq(cookbooks.id, recipes.cookbookId))
		.leftJoin(categories, eq(categories.id, recipes.categoryId))
		.leftJoin(authors, eq(authors.id, recipes.createdBy))
		.where(
			and(
				eq(mealPlanEntries.planId, planId),
				gte(mealPlanEntries.day, from),
				lte(mealPlanEntries.day, to),
				isNull(mealPlanEntries.deletedAt)
			)
		)
		.orderBy(asc(mealPlanEntries.day), asc(mealPlanEntries.position));

	const ownCookbooks = new Set(
		(
			await db
				.select({ id: cookbookEditors.cookbookId })
				.from(cookbookEditors)
				.where(eq(cookbookEditors.userId, viewerId))
		).map(({ id }) => id)
	);

	return rows.map(({ entry, recipe, cookbookName, categoryColor, authorUsername, available }) =>
		toPlanEntry(entry, {
			recipe: recipe?.id ? recipe : null,
			available: entry.kind !== 'recipe' || Boolean(available),
			color: categoryColor,
			detail:
				recipe?.cookbookId && ownCookbooks.has(recipe.cookbookId)
					? cookbookName
					: authorUsername
						? `von @${authorUsername}`
						: cookbookName
		})
	);
};

type EntryRow = typeof mealPlanEntries.$inferSelect;
type RecipeInfo = {
	id: string;
	title: string;
	image: (typeof recipes.$inferSelect)['image'];
};

const toPlanEntry = (
	entry: EntryRow,
	{
		recipe,
		available,
		color,
		detail
	}: {
		recipe: RecipeInfo | null;
		available: boolean;
		color: string | null;
		detail: string | null;
	}
): PlanEntry => {
	const base = {
		id: entry.id,
		day: entry.day,
		kind: entry.kind,
		title: entry.title,
		href: null,
		detail: null,
		image: null,
		color: null,
		available: true,
		url: null
	};
	if (entry.kind === 'link' && entry.url) {
		return {
			...base,
			href: entry.url,
			url: entry.url,
			detail: domainOf(entry.url),
			image: entry.imageUrl ? { src: previewImagePath(entry.imageUrl) } : null
		};
	}
	if (entry.kind === 'recipe') {
		if (!recipe || !available) return { ...base, available: false };
		const variant = recipe.image?.variants.avif[0] ?? recipe.image?.variants.webp[0];
		return {
			...base,
			title: recipe.title,
			href: `/rezept/${recipe.id}/${slugerize(recipe.title)}`,
			detail,
			color,
			image: variant ? { src: variant.url, placeholder: recipe.image?.placeholder } : null
		};
	}
	return base;
};

/** A single entry in the shape of the page, after adding or changing it */
export const getEntry = async (db: Database, planId: string, id: string, viewerId: string) => {
	const entry = await db.query.mealPlanEntries.findFirst({
		where: and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.planId, planId))
	});
	if (!entry) return null;
	const [found] = await listEntries(db, {
		planId,
		from: entry.day,
		to: entry.day,
		viewerId
	}).then((entries) => entries.filter((candidate) => candidate.id === id));
	return found ?? null;
};

const nextPosition = async (db: Database, planId: string, day: string) => {
	const [row] = await db
		.select({ max: sql<number | null>`max(${mealPlanEntries.position})` })
		.from(mealPlanEntries)
		.where(and(eq(mealPlanEntries.planId, planId), eq(mealPlanEntries.day, day)));
	return (row?.max ?? -1) + 1;
};

export type NewEntry = {
	planId: string;
	day: string;
	kind: PlanEntryKind;
	title: string;
	recipeId?: string | null;
	url?: string | null;
	imageUrl?: string | null;
	ingredients?: LinkIngredients | null;
	createdBy: string;
};

export const addEntry = async (db: Database, entry: NewEntry) => {
	const id = createId();
	await db.insert(mealPlanEntries).values({
		id,
		planId: entry.planId,
		day: entry.day,
		position: await nextPosition(db, entry.planId, entry.day),
		kind: entry.kind,
		title: entry.title,
		recipeId: entry.recipeId ?? null,
		url: entry.url ?? null,
		imageUrl: entry.imageUrl ?? null,
		ingredients: entry.ingredients ?? null,
		createdBy: entry.createdBy
	});
	return id;
};

/** The plan of an entry, to check that the person may change it */
export const findEntryPlan = async (db: Database, id: string) =>
	(
		await db.query.mealPlanEntries.findFirst({
			where: eq(mealPlanEntries.id, id),
			columns: { planId: true }
		})
	)?.planId ?? null;

/** Moves an entry to the end of another day and/or changes the text of a note or link */
export const updateEntry = async (
	db: Database,
	id: string,
	changes: { day?: string; title?: string }
) => {
	const entry = await db.query.mealPlanEntries.findFirst({ where: eq(mealPlanEntries.id, id) });
	if (!entry) return;
	await db
		.update(mealPlanEntries)
		.set({
			...(changes.day && changes.day !== entry.day
				? { day: changes.day, position: await nextPosition(db, entry.planId, changes.day) }
				: {}),
			...(changes.title && entry.kind !== 'recipe' ? { title: changes.title } : {})
		})
		.where(eq(mealPlanEntries.id, id));
};

export const removeEntry = (db: Database, id: string) =>
	db.update(mealPlanEntries).set({ deletedAt: new Date() }).where(eq(mealPlanEntries.id, id));

export const restoreEntry = (db: Database, id: string) =>
	db.update(mealPlanEntries).set({ deletedAt: null }).where(eq(mealPlanEntries.id, id));

/** Removed entries can be restored for a day, run by the daily job */
export const purgeRemovedEntries = async (db: Database, now = new Date()) =>
	(
		await db
			.delete(mealPlanEntries)
			.where(
				and(
					isNotNull(mealPlanEntries.deletedAt),
					lt(mealPlanEntries.deletedAt, new Date(now.getTime() - 24 * 60 * 60 * 1000))
				)
			)
	).rowCount;

/** What is planned for a day in all plans of a person, for the line on the home page */
export const listDayTitles = async (db: Database, userId: string, day: string) => {
	const plans = await listPlans(db, userId);
	if (!plans.length) return [];
	const entries = await Promise.all(
		plans.map(({ id }) => listEntries(db, { planId: id, from: day, to: day, viewerId: userId }))
	);
	return [...new Set(entries.flat().map(({ title }) => title))];
};

/** Hands the plan to the member who joined first after the owner */
const transferPlan = async (db: Database, planId: string, newOwnerId: string) =>
	db.transaction(async (tx) => {
		await tx
			.update(mealPlanMembers)
			.set({ role: 'editor' })
			.where(and(eq(mealPlanMembers.planId, planId), eq(mealPlanMembers.role, 'owner')));
		await tx
			.update(mealPlanMembers)
			.set({ role: 'owner' })
			.where(and(eq(mealPlanMembers.planId, planId), eq(mealPlanMembers.userId, newOwnerId)));
		await tx.update(mealPlans).set({ ownerId: newOwnerId }).where(eq(mealPlans.id, planId));
	});

const successorOf = async (db: Database, planId: string, userId: string) =>
	(
		await db
			.select({ userId: mealPlanMembers.userId })
			.from(mealPlanMembers)
			.where(and(eq(mealPlanMembers.planId, planId), ne(mealPlanMembers.userId, userId)))
			.orderBy(asc(mealPlanMembers.joinedAt))
			.limit(1)
	)[0]?.userId;

export const deletePlan = (db: Database, planId: string) =>
	db.delete(mealPlans).where(eq(mealPlans.id, planId));

/**
 * Leaving: the entries stay. An owner hands the plan to the member who joined first, a plan
 * without other members is deleted.
 */
export const leavePlan = async (db: Database, planId: string, userId: string) => {
	const role = await getPlanRole(db, planId, userId);
	if (!role) return;
	const successor = await successorOf(db, planId, userId);
	if (!successor) return deletePlan(db, planId);
	if (role === 'owner') await transferPlan(db, planId, successor);
	await db
		.delete(mealPlanMembers)
		.where(and(eq(mealPlanMembers.planId, planId), eq(mealPlanMembers.userId, userId)));
};

/** Before an account is deleted: shared plans go to the next member, the others go with it */
export const leaveAllPlans = async (db: Database, userId: string) => {
	const memberships = await db
		.select({ planId: mealPlanMembers.planId })
		.from(mealPlanMembers)
		.where(eq(mealPlanMembers.userId, userId));
	for (const { planId } of memberships) await leavePlan(db, planId, userId);
};

export const joinPlan = (db: Database, planId: string, userId: string) =>
	db.insert(mealPlanMembers).values({ planId, userId, role: 'editor' }).onConflictDoNothing();

/** All plans of a person with their entries, for the data export */
export const exportPlans = async (db: Database, userId: string) => {
	const plans = await listPlans(db, userId);
	if (!plans.length) return [];
	const entries = await db
		.select({
			planId: mealPlanEntries.planId,
			day: mealPlanEntries.day,
			kind: mealPlanEntries.kind,
			title: mealPlanEntries.title,
			url: mealPlanEntries.url,
			recipeId: mealPlanEntries.recipeId
		})
		.from(mealPlanEntries)
		.where(
			and(
				inArray(
					mealPlanEntries.planId,
					plans.map(({ id }) => id)
				),
				isNull(mealPlanEntries.deletedAt)
			)
		)
		.orderBy(asc(mealPlanEntries.day), asc(mealPlanEntries.position));
	return plans.map((plan) => ({
		label: plan.label,
		members: plan.members.map(({ name, username }) => ({ name, username })),
		entries: entries
			.filter((entry) => entry.planId === plan.id)
			.map(({ day, kind, title, url, recipeId }) => ({ day, kind, title, url, recipeId }))
	}));
};
