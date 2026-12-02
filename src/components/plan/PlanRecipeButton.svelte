<script lang="ts">
	import CalendarPlus from '@lucide/svelte/icons/calendar-plus';
	import { resolve } from '$app/paths';
	import Dialog from '#components/Dialog.svelte';
	import DayPicker from '#components/plan/DayPicker.svelte';
	import { me } from '#lib/me.svelte.js';
	import { addPlanEntry, removePlanEntry } from '#lib/planApi.js';
	import { formatWeekday, localToday } from '#lib/week.js';

	let { recipe }: { recipe: { id: string; title: string } } = $props();

	let open = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let planned = $state<{ entryId: string; planId: string; day: string } | null>(null);
	let today = $state(localToday());

	const plans = $derived(me.current?.plans ?? []);
	let chosenPlan = $state<string | null>(null);
	const planId = $derived(chosenPlan ?? plans[0]?.id ?? null);

	const start = () => {
		today = localToday();
		error = null;
		open = true;
	};

	const plan = async (day: string) => {
		busy = true;
		error = null;
		try {
			const result = await addPlanEntry({ planId, day, recipeId: recipe.id });
			if (!plans.length) await me.refresh();
			planned = { entryId: result.entry?.id ?? '', planId: result.planId, day };
			open = false;
		} catch (cause) {
			error = (cause as Error).message;
		} finally {
			busy = false;
		}
	};

	const undo = async () => {
		if (!planned) return;
		const { entryId } = planned;
		planned = null;
		await removePlanEntry(entryId).catch(() => {});
	};

	const dayName = (day: string) => (day === today ? 'heute' : formatWeekday(day));
</script>

<button type="button" class="btn" onclick={start}>
	<CalendarPlus size="1em" aria-hidden="true" /> Einplanen
</button>

{#if planned}
	<p class="planned" role="status">
		Für {dayName(planned.day)} eingeplant.
		<button type="button" class="link" onclick={undo}>Rückgängig</button> ·
		<a href="{resolve('/wochenplan/[[woche=week]]', {})}?plan={planned.planId}">Zum Wochenplan</a>
	</p>
{/if}

<Dialog bind:open title="„{recipe.title}“ einplanen">
	{#if error}<p class="message message--error" role="alert">{error}</p>{/if}
	{#if plans.length > 1}
		<div class="plans" role="radiogroup" aria-label="Wochenplan">
			{#each plans as option (option.id)}
				<button
					type="button"
					role="radio"
					aria-checked={option.id === planId}
					onclick={() => (chosenPlan = option.id)}>{option.label}</button
				>
			{/each}
		</div>
	{/if}
	<DayPicker start={today} {today} {busy} onpick={plan} />
</Dialog>

<style>
	.planned {
		flex-basis: 100%;
		order: -1;
		margin: 0;
		font-size: 0.9375rem;
		color: var(--color-text-muted);
	}
	.planned a,
	.link {
		padding: 0;
		font: inherit;
		color: var(--color-text);
		text-decoration: underline;
		background: none;
		border: none;
		cursor: pointer;
	}
	.plans {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		width: fit-content;
		padding: 0.25rem;
		background: var(--color-surface-muted);
		border-radius: var(--radius-pill);
	}
	.plans button {
		padding: 0.35rem 1rem;
		font: inherit;
		font-size: 0.9375rem;
		color: var(--color-text-muted);
		background: none;
		border: none;
		border-radius: var(--radius-pill);
		cursor: pointer;
	}
	.plans button[aria-checked='true'] {
		color: var(--color-text);
		background: var(--color-surface);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
	}
</style>
