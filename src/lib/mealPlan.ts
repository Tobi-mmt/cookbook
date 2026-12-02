/** Shared between the week planner page, the recipe page and the server, see `docs/spec-wochenplan.md` */

export type PlanEntryKind = 'recipe' | 'link' | 'note';

export type PlanEntry = {
	id: string;
	day: string;
	kind: PlanEntryKind;
	title: string;
	/** the recipe on this site or the page of a link, null for notes and recipes that are gone */
	href: string | null;
	/** below the title: the cookbook or author of a recipe, the domain of a link */
	detail: string | null;
	/** a small image, for links through `/api/wochenplan/bild` */
	image: { src: string; placeholder?: string } | null;
	/** the color of the category of a recipe, shown while there is no image */
	color: string | null;
	/** false when the recipe was deleted or hidden */
	available: boolean;
	/** the address of a link, for „Ins Kochbuch importieren“ */
	url: string | null;
};

export type PlanMember = {
	userId: string;
	username: string | null;
	name: string;
	role: 'owner' | 'editor';
};

export type PlanSummary = {
	id: string;
	role: 'owner' | 'editor';
	/** „Mein Plan“ or „Plan von @tobi“ */
	label: string;
	members: PlanMember[];
};

export const MAX_TITLE_LENGTH = 200;

/** The domain of a link without `www.` */
export const domainOf = (url: string) => {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
};

/** An address typed into the planner, also without `https://` as long as it looks like one */
export const parseLink = (text: string) => {
	const value = text.trim();
	if (/\s/.test(value)) return null;
	const candidate = /^https?:\/\//i.test(value)
		? value
		: /^(www\.)?[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(value)
			? `https://${value}`
			: null;
	if (!candidate) return null;
	try {
		const url = new URL(candidate);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
	} catch {
		return null;
	}
};

/** The id of a recipe of this site in a pasted link, e.g. `https://kochbuchbande.de/rezept/abc/suppe` */
export const recipeIdOfLink = (url: string, origin: string) => {
	const parsed = new URL(url);
	if (parsed.origin !== origin) return null;
	return parsed.pathname.match(/^\/rezept\/([\w-]+)(\/|$)/)?.[1] ?? null;
};
