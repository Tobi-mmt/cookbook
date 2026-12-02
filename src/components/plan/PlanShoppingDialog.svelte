<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import BringButton from '#components/BringButton.svelte';
	import Dialog from '#components/Dialog.svelte';
	import { MAX_SERVINGS, MIN_SERVINGS, type ShoppingDish } from '#lib/mealPlan.js';
	import { formatDayRange } from '#lib/week.js';

	let {
		planId,
		from,
		to,
		onclose
	}: { planId: string; from: string; to: string; onclose: () => void } = $props();

	let servings = $state(2);
	let dishes = $state<ShoppingDish[] | null>(null);
	let without = $state<string[]>([]);
	let failed = $state(false);
	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	const range = $derived(new URLSearchParams({ plan: planId, von: from, bis: to }));

	$effect(() => {
		fetch(`/api/wochenplan/einkaufsliste?${range}`)
			.then((response) => (response.ok ? response.json() : Promise.reject()))
			.then((data: { servings: number | null; dishes: ShoppingDish[] }) => {
				servings = data.servings ?? 2;
				dishes = data.dishes;
			})
			.catch(() => (failed = true));
	});

	const withIngredients = $derived(dishes?.filter(({ ingredientCount }) => ingredientCount) ?? []);
	const withoutIngredients = $derived(
		dishes?.filter(({ ingredientCount }) => !ingredientCount) ?? []
	);
	const chosen = $derived(withIngredients.filter(({ id }) => !without.includes(id)));

	const changeServings = (change: number) => {
		servings = Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, servings + change));
		clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			fetch('/api/wochenplan/einkaufsliste', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ planId, servings })
			}).catch(() => {});
		}, 400);
	};

	const toggle = (id: string) => {
		without = without.includes(id) ? without.filter((other) => other !== id) : [...without, id];
	};

	/** signed only when it is opened, see `/wochenplan/einkaufsliste` */
	const target = (goal: 'bring' | 'liste') =>
		`${resolve('/wochenplan/einkaufsliste')}?${new URLSearchParams({
			plan: planId,
			von: from,
			bis: to,
			personen: String(servings),
			ohne: without.join(','),
			ziel: goal
		})}`;
</script>

<Dialog open title="Einkaufsliste" {onclose}>
	<p class="hint">
		{formatDayRange(from, to)}
	</p>

	<div class="servings">
		<span>Für</span>
		<button
			type="button"
			class="btn btn--icon"
			aria-label="Eine Person weniger"
			disabled={servings <= MIN_SERVINGS}
			onclick={() => changeServings(-1)}><Minus size="1em" aria-hidden="true" /></button
		>
		<output aria-live="polite">{servings}</output>
		<button
			type="button"
			class="btn btn--icon"
			aria-label="Eine Person mehr"
			disabled={servings >= MAX_SERVINGS}
			onclick={() => changeServings(1)}><Plus size="1em" aria-hidden="true" /></button
		>
		<span>{servings === 1 ? 'Person' : 'Personen'}</span>
	</div>

	{#if failed}
		<p class="message message--error" role="alert">
			Die Einkaufsliste konnte nicht geladen werden. Versuche es gleich noch einmal.
		</p>
	{:else if !dishes}
		<p class="hint" aria-busy="true">Zutaten werden gesammelt …</p>
	{:else}
		<ul class="dishes">
			{#each withIngredients as dish (dish.id)}
				<li>
					<label>
						<input
							type="checkbox"
							checked={!without.includes(dish.id)}
							onchange={() => toggle(dish.id)}
						/>
						<span class="title">{dish.title}</span>
						<span class="count"
							>{dish.ingredientCount}
							{dish.ingredientCount === 1 ? 'Zutat' : 'Zutaten'}</span
						>
					</label>
				</li>
			{/each}
			{#each withoutIngredients as dish (dish.id)}
				<li class="empty">
					<span class="title">{dish.title}</span>
					<span class="count">keine Zutaten</span>
				</li>
			{/each}
		</ul>
		{#if !withIngredients.length}
			<p class="hint">In diesen Tagen ist nichts mit Zutaten geplant.</p>
		{/if}
	{/if}

	{#snippet actions()}
		{#if chosen.length}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in target() -->
			<a class="btn btn--quiet" href={target('liste')} target="_blank">Liste ansehen</a>
			<BringButton href={target('bring')} label="An Bring! senden" />
		{:else}
			<button type="button" class="btn" onclick={onclose}>Schließen</button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.hint {
		margin: 0;
	}
	.servings {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.servings output {
		min-width: 1.5rem;
		font-weight: 600;
		text-align: center;
	}
	.dishes {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--color-border);
	}
	.dishes li {
		border-bottom: 1px solid var(--color-border);
	}
	.dishes label,
	.empty {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
	}
	.dishes label {
		cursor: pointer;
	}
	.dishes input {
		flex-shrink: 0;
		width: 1.125rem;
		height: 1.125rem;
		accent-color: var(--color-dark);
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.count {
		flex-shrink: 0;
		font-size: 0.8125rem;
		color: var(--color-text-subtle);
	}
	.empty {
		padding-left: 1.875rem;
		color: var(--color-text-subtle);
	}
</style>
