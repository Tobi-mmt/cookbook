import { fetchThumbnail, isValidImageSignature } from '#lib/server/linkPreview.js';

const WEEK = 7 * 24 * 60 * 60;

/**
 * The preview image of a link in a week planner: fetched by the server, so the other site
 * never sees the members of the plan, and only cached by the CDN, never stored. The signature
 * limits it to images found when the link was planned.
 */
export async function GET({ url }) {
	const imageUrl = url.searchParams.get('u') ?? '';
	const signature = url.searchParams.get('s') ?? '';
	if (!imageUrl || !isValidImageSignature(imageUrl, signature)) {
		return new Response('Ungültige Adresse', { status: 403 });
	}
	try {
		const body = await fetchThumbnail(imageUrl);
		return new Response(new Uint8Array(body), {
			headers: {
				'content-type': 'image/webp',
				'cache-control': `public, max-age=${WEEK}, s-maxage=${WEEK}`,
				'x-content-type-options': 'nosniff'
			}
		});
	} catch {
		// the page shows the neutral placeholder, a later visit tries again
		return new Response('Bild nicht verfügbar', {
			status: 404,
			headers: { 'cache-control': 'public, max-age=3600, s-maxage=3600' }
		});
	}
}
