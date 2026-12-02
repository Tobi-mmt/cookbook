import sharp from 'sharp';
import { describe, expect, test, vi } from 'vitest';
import {
	fetchThumbnail,
	isFetchableUrl,
	isValidImageSignature,
	previewImagePath,
	readLinkPreview
} from './linkPreview';

vi.mock('./recipeImport/fetchResource', () => ({
	fetchPage: vi.fn(),
	fetchImage: vi.fn(() =>
		sharp({ create: { width: 1200, height: 800, channels: 3, background: '#d55' } })
			.jpeg()
			.toBuffer()
	)
}));

describe('link preview', () => {
	test('fetches only public web addresses', () => {
		expect(isFetchableUrl('https://www.chefkoch.de/rezept')).toBe(true);
		expect(isFetchableUrl('http://93.184.216.34/bild.jpg')).toBe(true);
		for (const url of [
			'http://localhost:5173/',
			'http://127.0.0.1/',
			'http://10.0.0.1/',
			'http://192.168.1.1/',
			'http://172.20.0.1/',
			'http://169.254.169.254/latest/meta-data',
			'http://[::1]/',
			'http://router.local/',
			'http://intranet/',
			'file:///etc/passwd',
			'https://user:pass@example.com/'
		]) {
			expect(isFetchableUrl(url), url).toBe(false);
		}
	});

	test('reads title, image and ingredients from recipe data before Open Graph', () => {
		const html = `<html><head><title>Seite</title>
			<meta property="og:title" content="OG Titel"><meta property="og:image" content="/og.jpg">
			<script type="application/ld+json">{"@type":"Recipe","name":"Pasta alla Norma","image":"https://cdn.example.com/norma.jpg","recipeYield":"4 Portionen","recipeIngredient":["2  Auberginen","400 g Spaghetti"]}</script>
			</head></html>`;
		expect(readLinkPreview(html, 'https://example.com/norma')).toEqual({
			title: 'Pasta alla Norma',
			imageUrl: 'https://cdn.example.com/norma.jpg',
			ingredients: { yield: '4 Portionen', items: ['2 Auberginen', '400 g Spaghetti'] }
		});
	});

	test('falls back to Open Graph, the title tag and the domain', () => {
		expect(
			readLinkPreview(
				'<meta property="og:title" content="  Schnelle   Suppe "><meta property="og:image" content="/bild.jpg">',
				'https://www.example.com/a'
			)
		).toMatchObject({ title: 'Schnelle Suppe', imageUrl: 'https://www.example.com/bild.jpg' });
		expect(readLinkPreview('<title>Nur Titel</title>', 'https://example.com/')).toEqual({
			title: 'Nur Titel',
			imageUrl: null,
			ingredients: { yield: null, items: [] }
		});
		expect(
			readLinkPreview(
				'<meta property="og:image" content="http://127.0.0.1/x.jpg">',
				'https://www.example.com/'
			)
		).toMatchObject({ title: 'example.com', imageUrl: null });
	});

	test('signs the addresses of preview images', () => {
		const url = 'https://cdn.example.com/norma.jpg';
		const params = new URL(previewImagePath(url), 'https://kochbuchbande.de').searchParams;
		expect(params.get('u')).toBe(url);
		expect(isValidImageSignature(url, params.get('s')!)).toBe(true);
		expect(isValidImageSignature('https://evil.example.com/x.jpg', params.get('s')!)).toBe(false);
		expect(isValidImageSignature(url, 'short')).toBe(false);
	});

	test('turns the image of a link into a small square WebP', async () => {
		const thumbnail = await fetchThumbnail('https://cdn.example.com/norma.jpg');
		expect(await sharp(thumbnail).metadata()).toMatchObject({
			format: 'webp',
			width: 160,
			height: 160
		});
		await expect(fetchThumbnail('http://127.0.0.1/x.jpg')).rejects.toThrow();
	});
});
