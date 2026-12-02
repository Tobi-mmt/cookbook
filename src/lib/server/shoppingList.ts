import { createHmac, timingSafeEqual } from 'node:crypto';
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import type { Database } from './db/client';
import { cookbooks, ingredients, mealPlanEntries, mealPlans, recipes } from './db/schema';
import { fetchLinkPreview, isFetchableUrl, previewImagePath } from './linkPreview';
import { recipeAvailable } from './mealPlans';
import { hitRateLimit } from './rateLimit';
import { parseIngredient } from './recipeImport/parseIngredient';
import { appSecret } from './secret';
import { MAX_SERVINGS, MIN_SERVINGS, type ShoppingDish } from '../mealPlan';
import { isServing, parseYield } from '../portionUnit';
import { addDays, isDay } from '../week';

/** See section 9 of `docs/spec-wochenplan.md` */

export type Amount = { quantity: number | null; unit: string | null; name: string };

/** A dish of the shopping list with its ingredients for `portion` servings, if it counts them */
export type ShoppingSource = {
	ingredients: Amount[];
	/** null when the dish is not counted in servings, e.g. a cake, then it is not scaled */
	servings: number | null;
};

const METRIC: Record<string, { base: 'g' | 'ml'; factor: number }> = {
	g: { base: 'g', factor: 1 },
	gr: { base: 'g', factor: 1 },
	gramm: { base: 'g', factor: 1 },
	kg: { base: 'g', factor: 1000 },
	ml: { base: 'ml', factor: 1 },
	cl: { base: 'ml', factor: 10 },
	dl: { base: 'ml', factor: 100 },
	l: { base: 'ml', factor: 1000 },
	liter: { base: 'ml', factor: 1000 }
};

/** Plurals and abbreviations of the other units, so that "1 Zehe" and "2 Zehen" are added up */
const SAME_UNIT: Record<string, string> = {
	zehen: 'zehe',
	dosen: 'dose',
	prisen: 'prise',
	scheiben: 'scheibe',
	flaschen: 'flasche',
	gläser: 'glas',
	tassen: 'tasse',
	stangen: 'stange',
	zweige: 'zweig',
	köpfe: 'kopf',
	knollen: 'knolle',
	blätter: 'blatt',
	packungen: 'packung',
	päckchen: 'packung',
	pck: 'packung',
	pkt: 'packung',
	stk: 'stück'
};

const normalizeText = (text: string) => text.replace(/\s+/g, ' ').trim().toLocaleLowerCase('de');

/** "Zwiebel" and "Zwiebeln" or "Tomate" and "Tomaten" are one ingredient, short words are kept */
const nameKeyOf = (name: string) =>
	normalizeText(name).replace(/(\p{L}{3,}?)(?:en|n|e|s)$/u, (word, stem: string) =>
		word.length >= 5 ? stem : word
	);

const unitKey = (unit: string | null) => {
	if (!unit) return '';
	const key = normalizeText(unit).replace(/\.$/, '');
	return METRIC[key]?.base ?? SAME_UNIT[key] ?? key;
};

const formatNumber = (value: number, fractionDigits: number) =>
	value.toLocaleString('de-DE', { maximumFractionDigits: fractionDigits, useGrouping: false });

/** 1250 g → "1,25 kg", 2.4 Zehen → "2,5 Zehen", pieces are rounded up to quarters */
const formatAmount = (quantity: number, unit: string | null, base: string) => {
	if (base === 'g' || base === 'ml') {
		if (quantity >= 1000) {
			return `${formatNumber(quantity / 1000, 2)} ${base === 'g' ? 'kg' : 'l'}`;
		}
		return `${formatNumber(Math.ceil(quantity), 0)} ${base}`;
	}
	const rounded = formatNumber(Math.ceil(quantity * 4 - 1e-9) / 4, 2);
	return unit ? `${rounded} ${unit}` : rounded;
};

type Line = {
	name: string;
	nameKey: string;
	unitKey: string;
	unit: string | null;
	quantity: number | null;
	/** the unit as written where the quantity was largest, e.g. "Zehen" rather than "Zehe" */
	largest: number;
};

/**
 * All ingredients of the dishes for `servings` people as lines for Bring!: the same ingredient in
 * the same unit is added up, metric units are converted, ingredients without a quantity are
 * listed once and dropped when the same ingredient also comes with a quantity.
 */
export const combineIngredients = (sources: ShoppingSource[], servings: number): string[] => {
	const lines = new Map<string, Line>();
	for (const source of sources) {
		const factor = source.servings && source.servings > 0 ? servings / source.servings : 1;
		for (const { quantity, unit, name } of source.ingredients) {
			const nameKey = nameKeyOf(name);
			if (!nameKey) continue;
			const key = unitKey(unit);
			const metric = unit ? METRIC[normalizeText(unit).replace(/\.$/, '')] : undefined;
			const amount = quantity ? quantity * factor * (metric?.factor ?? 1) : null;
			const id = `${nameKey}\u0000${amount === null ? '' : key}`;
			const line = lines.get(id);
			if (!line) {
				lines.set(id, {
					name: name.trim(),
					nameKey,
					unitKey: amount === null ? '' : key,
					unit: metric ? null : unit,
					quantity: amount,
					largest: amount ?? 0
				});
				continue;
			}
			if (amount === null) continue;
			line.quantity = (line.quantity ?? 0) + amount;
			// the plural is the longer form: "3 Zwiebeln", not "3 Zwiebel"
			if (name.trim().length > line.name.length) line.name = name.trim();
			if (amount > line.largest) {
				line.largest = amount;
				if (!metric) line.unit = unit;
			}
		}
	}
	const withQuantity = new Set(
		[...lines.values()].filter(({ quantity }) => quantity !== null).map(({ nameKey }) => nameKey)
	);
	return [...lines.values()]
		.filter(({ quantity, nameKey }) => quantity !== null || !withQuantity.has(nameKey))
		.map(({ name, unit, unitKey: key, quantity }) =>
			quantity === null ? name : `${formatAmount(quantity, unit, key)} ${name}`
		);
};

/** How many servings a linked recipe makes, null for anything else like "1 Kuchen" */
export const servingsOfYield = (value: string | null | undefined) => {
	const parsed = parseYield(value ?? undefined);
	return parsed && parsed.count > 0 && isServing(parsed.unit) ? parsed.count : null;
};

export const isValidServings = (value: unknown): value is number =>
	Number.isInteger(value) && Number(value) >= MIN_SERVINGS && Number(value) <= MAX_SERVINGS;

/** At most one week, so that a list never grows without limit */
export const isValidRange = (from: unknown, to: unknown): from is string =>
	isDay(from) && isDay(to) && from <= to && to <= addDays(from, 6);

type EntryWithIngredients = {
	id: string;
	day: string;
	kind: 'recipe' | 'link' | 'note';
	title: string;
	url: string | null;
	imageUrl: string | null;
	image: string | null;
	source: ShoppingSource | null;
};

/** The entries of the days with what they add to the shopping list */
const loadEntries = async (
	db: Database,
	{ planId, from, to }: { planId: string; from: string; to: string }
): Promise<EntryWithIngredients[]> => {
	const rows = await db
		.select({
			entry: mealPlanEntries,
			recipe: {
				id: recipes.id,
				title: recipes.title,
				image: recipes.image,
				portion: recipes.portion,
				portionUnit: recipes.portionUnit
			},
			available: recipeAvailable
		})
		.from(mealPlanEntries)
		.leftJoin(recipes, eq(recipes.id, mealPlanEntries.recipeId))
		.leftJoin(cookbooks, eq(cookbooks.id, recipes.cookbookId))
		.where(
			and(
				eq(mealPlanEntries.planId, planId),
				gte(mealPlanEntries.day, from),
				lte(mealPlanEntries.day, to),
				isNull(mealPlanEntries.deletedAt)
			)
		)
		.orderBy(asc(mealPlanEntries.day), asc(mealPlanEntries.position));

	const recipeIds = rows
		.filter(({ entry, available }) => entry.kind === 'recipe' && available)
		.map(({ recipe }) => recipe?.id)
		.filter((id): id is string => Boolean(id));
	const recipeIngredients = recipeIds.length
		? await db
				.select({
					recipeId: ingredients.recipeId,
					name: ingredients.name,
					quantity: ingredients.quantity,
					unit: ingredients.unit
				})
				.from(ingredients)
				.where(and(inArray(ingredients.recipeId, recipeIds), eq(ingredients.kind, 'ingredient')))
				.orderBy(asc(ingredients.recipeId), asc(ingredients.position))
		: [];

	return rows.map(({ entry, recipe, available }) => {
		const base = {
			id: entry.id,
			day: entry.day,
			kind: entry.kind,
			title: entry.title,
			url: entry.url,
			imageUrl: entry.imageUrl,
			image: null,
			source: null
		};
		if (entry.kind === 'recipe') {
			if (!recipe?.id || !available) return base;
			const variants = recipe.image?.variants.webp ?? [];
			return {
				...base,
				title: recipe.title,
				image: (variants.find(({ width }) => width >= 800) ?? variants.at(-1))?.url ?? null,
				source: {
					ingredients: recipeIngredients
						.filter((ingredient) => ingredient.recipeId === recipe.id)
						.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
					servings: isServing(recipe.portionUnit) ? recipe.portion : null
				}
			};
		}
		if (entry.kind === 'link' && entry.ingredients?.items.length) {
			return {
				...base,
				source: {
					ingredients: entry.ingredients.items.map(parseIngredient),
					servings: servingsOfYield(entry.ingredients.yield)
				}
			};
		}
		return base;
	});
};

/**
 * Reads the ingredients of links that were planned before the shopping list existed or whose
 * page could not be loaded then. Within the rate limit for links of the person.
 */
export const fillLinkIngredients = async (
	db: Database,
	{ planId, from, to, userId }: { planId: string; from: string; to: string; userId: string }
) => {
	const missing = await db
		.select({ id: mealPlanEntries.id, url: mealPlanEntries.url })
		.from(mealPlanEntries)
		.where(
			and(
				eq(mealPlanEntries.planId, planId),
				eq(mealPlanEntries.kind, 'link'),
				gte(mealPlanEntries.day, from),
				lte(mealPlanEntries.day, to),
				isNull(mealPlanEntries.deletedAt),
				isNull(mealPlanEntries.ingredients)
			)
		);
	await Promise.all(
		missing.map(async ({ id, url }) => {
			if (!url) return;
			if (isFetchableUrl(url) && !(await hitRateLimit(db, `plan-link:${userId}`, 60, 60 * 60))) {
				return;
			}
			const { ingredients: found } = await fetchLinkPreview(url);
			if (!found) return;
			await db
				.update(mealPlanEntries)
				.set({ ingredients: found })
				.where(eq(mealPlanEntries.id, id));
		})
	);
};

/** The dishes of the days for the dialog, with how many ingredients each adds */
export const listShoppingDishes = async (
	db: Database,
	range: { planId: string; from: string; to: string }
): Promise<ShoppingDish[]> =>
	(await loadEntries(db, range)).map(({ id, day, title, source }) => ({
		id,
		day,
		title,
		ingredientCount: source?.ingredients.length ?? 0
	}));

export const getServings = async (db: Database, planId: string) =>
	(
		await db.query.mealPlans.findFirst({
			where: eq(mealPlans.id, planId),
			columns: { servings: true }
		})
	)?.servings ?? null;

export const setServings = (db: Database, planId: string, servings: number) =>
	db.update(mealPlans).set({ servings }).where(eq(mealPlans.id, planId));

export type ShoppingList = {
	dishes: { title: string; href: string | null }[];
	ingredients: string[];
	/** an absolute address or a path on this site */
	image: string | null;
};

/** The shopping list of the days, without the entries in `without` */
export const buildShoppingList = async (
	db: Database,
	{ planId, from, to, servings, without }: ShoppingListParams
): Promise<ShoppingList> => {
	const entries = (await loadEntries(db, { planId, from, to })).filter(
		({ id, source }) => source && !without.includes(id)
	);
	const firstImage = entries.find(({ image, imageUrl }) => image || imageUrl);
	return {
		dishes: entries.map(({ title, kind, url }) => ({
			title,
			href: kind === 'link' ? url : null
		})),
		ingredients: combineIngredients(
			entries.map(({ source }) => source!),
			servings
		),
		image:
			firstImage?.image ?? (firstImage?.imageUrl ? previewImagePath(firstImage.imageUrl) : null)
	};
};

/* The signed address of a shopping list, which Bring! loads without logging in */

export type ShoppingListParams = {
	planId: string;
	from: string;
	to: string;
	servings: number;
	/** entries that were deselected */
	without: string[];
};

export const SHOPPING_LINK_DAYS = 7;

const shoppingSignature = (params: ShoppingListParams, validUntil: number) =>
	createHmac('sha256', appSecret())
		.update(
			[
				'shopping-list',
				params.planId,
				params.from,
				params.to,
				params.servings,
				params.without.join(','),
				validUntil
			].join('|')
		)
		.digest('base64url')
		.slice(0, 22);

/** e.g. `/einkaufsliste?plan=…&von=2026-12-02&bis=2026-12-06&personen=2&ohne=&gueltig=…&s=…` */
export const shoppingListPath = (params: ShoppingListParams, now = new Date()) => {
	const validUntil = Math.floor(now.getTime() / 1000) + SHOPPING_LINK_DAYS * 24 * 60 * 60;
	return `/einkaufsliste?${new URLSearchParams({
		plan: params.planId,
		von: params.from,
		bis: params.to,
		personen: String(params.servings),
		ohne: params.without.join(','),
		gueltig: String(validUntil),
		s: shoppingSignature(params, validUntil)
	})}`;
};

/** The parameters of a signed shopping list, null if the link is invalid or expired */
export const readShoppingListParams = (
	search: URLSearchParams,
	now = new Date()
): ShoppingListParams | null => {
	const planId = search.get('plan');
	const from = search.get('von');
	const to = search.get('bis');
	const servings = Number(search.get('personen'));
	const validUntil = Number(search.get('gueltig'));
	const given = search.get('s') ?? '';
	if (!planId || !isValidRange(from, to) || !isValidServings(servings)) return null;
	if (!Number.isInteger(validUntil) || validUntil * 1000 < now.getTime()) return null;
	const params = {
		planId,
		from,
		to: to as string,
		servings,
		without: (search.get('ohne') ?? '').split(',').filter(Boolean)
	};
	const expected = Buffer.from(shoppingSignature(params, validUntil));
	const actual = Buffer.from(given);
	return expected.length === actual.length && timingSafeEqual(expected, actual) ? params : null;
};

export const BRING_ORIGIN = 'https://api.getbring.com';

/** The import of Bring!, which loads the list and opens the app */
export const bringImportUrl = (listUrl: string, servings: number) =>
	`${BRING_ORIGIN}/rest/bringrecipes/deeplink?${new URLSearchParams({
		url: listUrl,
		source: 'web',
		baseQuantity: String(servings),
		requestedQuantity: String(servings)
	})}`;
