<script lang="ts" module>
	import type { RecipeSummary } from '#types';

	/** the own recipes are loaded once per page view, all fields of the planner share them */
	let ownRecipes: Promise<RecipeSummary[]> | undefined;
	const loadOwnRecipes = () =>
		(ownRecipes ??= fetch('/api/me/rezepte')
			.then((response) => (response.ok ? response.json() : []))
			.catch(() => {
				ownRecipes = undefined;
				return [];
			}));
</script>

<script lang="ts">
	import Link from '@lucide/svelte/icons/link';
	import StickyNote from '@lucide/svelte/icons/sticky-note';
	import { onMount } from 'svelte';
	import { me } from '#lib/me.svelte.js';
	import { domainOf, MAX_TITLE_LENGTH, parseLink } from '#lib/mealPlan.js';

	type Option =
		| { kind: 'recipe'; id: string; title: string; detail: string | null; heading?: string }
		| { kind: 'text'; title: string; link: string | null };

	let {
		label,
		onsubmit,
		onclose
	}: {
		/** for screen readers, e.g. „Für Mittwoch eintragen“ */
		label: string;
		onsubmit: (value: { recipeId?: string; text?: string; title: string }) => void;
		onclose: () => void;
	} = $props();

	const id = $props.id();
	let input = $state<HTMLInputElement>();
	let root = $state<HTMLElement>();
	let value = $state('');
	let active = $state(0);
	let own = $state<RecipeSummary[]>([]);
	let found = $state<{ id: string; title: string; author: string | null }[]>([]);

	onMount(() => {
		input?.focus();
		loadOwnRecipes().then((list) => (own = list));
	});

	const term = $derived(value.trim());
	const link = $derived(parseLink(term));
	const cookbookName = (cookbookId: string) =>
		me.current?.cookbooks.find(({ id }) => id === cookbookId)?.name ?? null;

	const normalize = (text: string) =>
		text
			.toLowerCase()
			.normalize('NFKD')
			.replace(/\p{Diacritic}/gu, '');

	const ownMatches = $derived(
		term.length < 2 || link
			? []
			: own.filter(({ title }) => normalize(title).includes(normalize(term))).slice(0, 5)
	);

	// the global search, a little delayed while typing
	$effect(() => {
		const query = term;
		if (query.length < 2 || link) {
			found = [];
			return;
		}
		const controller = new AbortController();
		const timer = setTimeout(() => {
			fetch(`/api/suche?q=${encodeURIComponent(query)}`, { signal: controller.signal })
				.then((response) => response.json())
				.then((result: { recipes: { id: string; title: string; author: string | null }[] }) => {
					found = result.recipes;
				})
				.catch(() => {});
		}, 200);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	/**
	 * The typed text first, Enter saves it. Then the own recipes, also those the global search
	 * found by an ingredient, then the recipes of others.
	 */
	const options = $derived.by((): Option[] => {
		if (!term) return [];
		const ownById = new Map(own.map((recipe) => [recipe.id, recipe]));
		const mine = [...ownMatches, ...found.flatMap(({ id }) => ownById.get(id) ?? [])].filter(
			(recipe, index, list) => list.findIndex(({ id }) => id === recipe.id) === index
		);
		return [
			{ kind: 'text', title: term, link },
			...mine.slice(0, 5).map((recipe, index): Option => ({
				kind: 'recipe',
				id: recipe.id,
				title: recipe.title,
				detail: cookbookName(recipe.cookbookId),
				heading: index === 0 ? 'Meine Rezepte' : undefined
			})),
			...found
				.filter(({ id }) => !ownById.has(id))
				.slice(0, 4)
				.map((recipe, index): Option => ({
					kind: 'recipe',
					id: recipe.id,
					title: recipe.title,
					detail: recipe.author ? `von @${recipe.author}` : null,
					heading: index === 0 ? 'Alle Rezepte' : undefined
				}))
		];
	});

	// a new term starts again at the typed text, which Enter saves
	$effect(() => {
		void term;
		active = 0;
	});

	const choose = (option: Option) => {
		if (option.kind === 'recipe') onsubmit({ recipeId: option.id, title: option.title });
		else
			onsubmit({ text: option.title, title: option.link ? domainOf(option.link) : option.title });
		value = '';
		found = [];
		input?.focus();
	};

	const onkeydown = (event: KeyboardEvent) => {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			active = Math.min(active + 1, options.length - 1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			active = Math.max(active - 1, 0);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const option = options[active];
			if (option) choose(option);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			onclose();
		}
	};
</script>

<svelte:window
	onpointerdown={(event) => {
		if (root && !root.contains(event.target as Node) && !value.trim()) onclose();
	}}
/>

<div class="entry-input" bind:this={root}>
	<input
		bind:this={input}
		bind:value
		class="input"
		type="text"
		role="combobox"
		aria-label={label}
		aria-expanded={options.length > 0}
		aria-controls="{id}-options"
		aria-activedescendant={options.length ? `${id}-option-${active}` : undefined}
		aria-autocomplete="list"
		autocomplete="off"
		enterkeyhint="done"
		maxlength={MAX_TITLE_LENGTH}
		placeholder="Rezept suchen, Link einfügen oder einfach hinschreiben"
		{onkeydown}
	/>
	{#if options.length}
		<ul id="{id}-options" class="options" role="listbox" aria-label="Vorschläge">
			{#each options as option, index (option.kind === 'recipe' ? option.id : 'text')}
				{#if option.kind === 'recipe' && option.heading}
					<li class="group" role="presentation">{option.heading}</li>
				{/if}
				<!-- the keyboard stays in the field, see onkeydown -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="{id}-option-{index}"
					role="option"
					aria-selected={index === active}
					class:active={index === active}
					onpointerdown={(event) => event.preventDefault()}
					onclick={() => choose(option)}
				>
					{#if option.kind === 'recipe'}
						<span class="title">{option.title}</span>
						{#if option.detail}<span class="detail">{option.detail}</span>{/if}
					{:else if option.link}
						<span class="title with-icon"
							><Link size="1em" aria-hidden="true" /> Link eintragen</span
						>
						<span class="detail">{domainOf(option.link)}</span>
					{:else}
						<span class="title with-icon"
							><StickyNote size="1em" aria-hidden="true" /> „{option.title}“ eintragen</span
						>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.entry-input {
		position: relative;
	}
	.options {
		position: absolute;
		top: calc(100% + 0.25rem);
		right: 0;
		left: 0;
		z-index: 5;
		max-height: 20rem;
		margin: 0;
		padding: 0.35rem 0;
		overflow-y: auto;
		list-style: none;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.08);
	}
	.group {
		padding: 0.5rem 0.9rem 0.2rem;
		font-size: 0.75rem;
		color: var(--color-text-subtle);
	}
	[role='option'] {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		padding: 0.5rem 0.9rem;
		cursor: pointer;
	}
	[role='option']:hover,
	.active {
		background: var(--color-surface-muted);
	}
	.title {
		font-size: 0.9375rem;
	}
	.with-icon {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		color: var(--color-text-muted);
	}
	.detail {
		font-size: 0.8125rem;
		color: var(--color-text-subtle);
	}
</style>
