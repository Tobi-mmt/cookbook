import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { parse } from 'node-html-parser';
import sharp from 'sharp';
import { MAX_TITLE_LENGTH, domainOf, type LinkIngredients } from '../mealPlan';
import { extractRecipe } from './recipeImport/extract';
import { fetchImage, fetchPage } from './recipeImport/fetchResource';
import { appSecret } from './secret';

/** Size of the preview images of links in the week planner, twice the shown size */
export const THUMBNAIL_SIZE = 160;

const PRIVATE_IPV4 = [
	/^0\./,
	/^10\./,
	/^127\./,
	/^169\.254\./,
	/^172\.(1[6-9]|2\d|3[01])\./,
	/^192\.168\./,
	/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./
];

/**
 * Only public web addresses are fetched: no other protocols, no `localhost`, no IP addresses of
 * private networks and no IPv6 addresses, which hardly any recipe site uses.
 */
export const isFetchableUrl = (value: string) => {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return false;
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
	if (url.username || url.password) return false;
	const host = url.hostname.toLowerCase().replace(/\.$/, '');
	if (!host.includes('.') || /\.(local|localhost|internal|home|lan)$/.test(host)) return false;
	if (host.startsWith('[') || isIP(host) === 6) return false;
	if (isIP(host) === 4) return !PRIVATE_IPV4.some((range) => range.test(host));
	return true;
};

const meta = (root: ReturnType<typeof parse>, ...names: string[]) => {
	for (const name of names) {
		const content = root
			.querySelector(`meta[property="${name}"], meta[name="${name}"]`)
			?.getAttribute('content')
			?.trim();
		if (content) return content;
	}
	return undefined;
};

const clean = (text: string | undefined) =>
	text?.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH) || undefined;

const MAX_INGREDIENTS = 100;

/** Title and image of a page, from its recipe data, Open Graph or `<title>`, and its ingredients */
export const readLinkPreview = (html: string, url: string): LinkPreview => {
	const root = parse(html);
	const recipe = extractRecipe(html);
	const title = clean(
		recipe?.name ??
			meta(root, 'og:title', 'twitter:title') ??
			root.querySelector('title')?.textContent
	);
	const image = recipe?.image ?? meta(root, 'og:image', 'og:image:url', 'twitter:image');
	let imageUrl: string | undefined;
	try {
		imageUrl = image ? new URL(image, url).href : undefined;
	} catch {
		imageUrl = undefined;
	}
	return {
		title: title ?? domainOf(url),
		imageUrl: imageUrl && isFetchableUrl(imageUrl) ? imageUrl : null,
		ingredients: {
			yield: clean(recipe?.yield) ?? null,
			items: (recipe?.ingredients ?? [])
				.map((line) => clean(line))
				.filter((line): line is string => Boolean(line))
				.slice(0, MAX_INGREDIENTS)
		}
	};
};

export type LinkPreview = {
	title: string;
	imageUrl: string | null;
	/** null when the page could not be loaded, so that the shopping list tries again */
	ingredients: LinkIngredients | null;
};

/** Loads the page of a link, if it cannot be loaded the title is its domain */
export const fetchLinkPreview = async (url: string): Promise<LinkPreview> => {
	if (!isFetchableUrl(url)) {
		return { title: domainOf(url), imageUrl: null, ingredients: { yield: null, items: [] } };
	}
	try {
		return readLinkPreview(await fetchPage(url), url);
	} catch {
		return { title: domainOf(url), imageUrl: null, ingredients: null };
	}
};

const signature = (url: string) =>
	createHmac('sha256', appSecret()).update(`plan-image:${url}`).digest('base64url').slice(0, 22);

export const isValidImageSignature = (url: string, given: string) => {
	const expected = Buffer.from(signature(url));
	const actual = Buffer.from(given);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
};

/** The proxy only loads images we found ourselves, otherwise anybody could use it for any image */
export const previewImagePath = (url: string) =>
	`/api/wochenplan/bild?${new URLSearchParams({ u: url, s: signature(url) })}`;

/** The preview image of a link, small and as WebP, never stored */
export const fetchThumbnail = async (url: string) => {
	if (!isFetchableUrl(url)) throw new Error('Not a public address');
	const input = await fetchImage(url);
	return sharp(input, { animated: false })
		.rotate()
		.resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'cover' })
		.webp({ quality: 70 })
		.toBuffer();
};
