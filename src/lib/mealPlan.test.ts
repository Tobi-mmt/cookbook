import { describe, expect, test } from 'vitest';
import { domainOf, parseLink, recipeIdOfLink } from './mealPlan';

describe('meal plan input', () => {
	test('recognizes links, also without https://', () => {
		expect(parseLink('https://www.chefkoch.de/rezepte/123')).toBe(
			'https://www.chefkoch.de/rezepte/123'
		);
		expect(parseLink(' smittenkitchen.com/norma ')).toBe('https://smittenkitchen.com/norma');
		expect(parseLink('www.example.org')).toBe('https://www.example.org/');
	});

	test('keeps everything else as a note', () => {
		expect(parseLink('Nudeln mit Pesto')).toBeNull();
		expect(parseLink('Reste')).toBeNull();
		expect(parseLink('Pizza bei z.B. Luigi')).toBeNull();
		expect(parseLink('ftp://example.com/file')).toBeNull();
		expect(parseLink('javascript:alert(1)')).toBeNull();
	});

	test('finds recipes of this site in links', () => {
		const origin = 'https://kochbuchbande.de';
		expect(recipeIdOfLink('https://kochbuchbande.de/rezept/abc123/suppe', origin)).toBe('abc123');
		expect(recipeIdOfLink('https://kochbuchbande.de/rezept/abc123', origin)).toBe('abc123');
		expect(recipeIdOfLink('https://example.com/rezept/abc123/suppe', origin)).toBeNull();
		expect(recipeIdOfLink('https://kochbuchbande.de/@tobi', origin)).toBeNull();
	});

	test('shows the domain without www', () => {
		expect(domainOf('https://www.smittenkitchen.com/2020/norma')).toBe('smittenkitchen.com');
	});
});
