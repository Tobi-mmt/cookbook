import {
	MAX_TITLE_LENGTH,
	domainOf,
	parseLink,
	recipeIdOfLink,
	type LinkIngredients,
	type PlanEntryKind
} from '../mealPlan';
import { cleanSourceUrl } from '../sourceUrl';
import type { Database } from './db/client';
import { fetchLinkPreview } from './linkPreview';
import { findVisibleRecipe } from './mealPlans';
import { hitRateLimit } from './rateLimit';

export type EntryContent = {
	kind: PlanEntryKind;
	title: string;
	recipeId?: string;
	url?: string;
	imageUrl?: string | null;
	ingredients?: LinkIngredients | null;
};

/**
 * What one input field of the planner becomes: a chosen recipe, a link (a recipe of this site
 * if it points to one) or a note. Returns a message for the person if it cannot be planned.
 */
export const resolveEntryContent = async (
	db: Database,
	{
		userId,
		origin,
		recipeId,
		text
	}: { userId: string; origin: string; recipeId?: unknown; text?: unknown }
): Promise<EntryContent | string> => {
	if (typeof recipeId === 'string' && recipeId) {
		const recipe = await findVisibleRecipe(db, recipeId);
		if (!recipe) return 'Dieses Rezept gibt es nicht mehr.';
		return { kind: 'recipe', title: recipe.title, recipeId: recipe.id };
	}

	const value = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
	if (!value) return 'Bitte schreib etwas hinein.';
	if (value.length > MAX_TITLE_LENGTH) return `Höchstens ${MAX_TITLE_LENGTH} Zeichen`;

	const link = parseLink(value);
	if (!link) return { kind: 'note', title: value };

	const url = cleanSourceUrl(link);
	const ownRecipeId = recipeIdOfLink(url, origin);
	const ownRecipe = ownRecipeId && (await findVisibleRecipe(db, ownRecipeId));
	if (ownRecipe) return { kind: 'recipe', title: ownRecipe.title, recipeId: ownRecipe.id };

	// beyond the limit links are still planned, only without looking at the page
	const preview = (await hitRateLimit(db, `plan-link:${userId}`, 60, 60 * 60))
		? await fetchLinkPreview(url)
		: { title: domainOf(url), imageUrl: null, ingredients: null };
	return { kind: 'link', url, ...preview };
};
