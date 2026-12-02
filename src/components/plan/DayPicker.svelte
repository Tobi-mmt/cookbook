<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { addDays, formatShortDay, formatWeek, mondayOf, weekDays } from '#lib/week.js';

	let {
		start,
		today,
		current = null,
		busy = false,
		weekly = false,
		onpick
	}: {
		/** the first of the seven days shown */
		start: string;
		today: string;
		/** the day of the entry that is moved, marked and not selectable */
		current?: string | null;
		busy?: boolean;
		/** Monday to Sunday of a calendar week instead of the next seven days */
		weekly?: boolean;
		onpick: (day: string) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let first = $state(weekly ? mondayOf(start) : start);
	const days = $derived(weekDays(first));

	const label = (day: string) => {
		if (day === today) return 'Heute';
		if (day === addDays(today, 1)) return 'Morgen';
		return formatShortDay(day);
	};
</script>

<!-- Seven days as chips, the arrows go a week back or forth -->
<div class="day-picker">
	<div class="nav">
		<button
			type="button"
			class="btn btn--quiet btn--icon"
			aria-label="Eine Woche früher"
			onclick={() => (first = addDays(first, -7))}
			><ChevronLeft size="1.1em" aria-hidden="true" /></button
		>
		<span
			>{weekly
				? formatWeek(first)
				: `${formatShortDay(days[0])} – ${formatShortDay(days[6])}`}</span
		>
		<button
			type="button"
			class="btn btn--quiet btn--icon"
			aria-label="Eine Woche später"
			onclick={() => (first = addDays(first, 7))}
			><ChevronRight size="1.1em" aria-hidden="true" /></button
		>
	</div>
	<div class="days">
		{#each days as day (day)}
			<button
				type="button"
				class="chip"
				class:chip--today={day === today}
				aria-current={day === current ? 'date' : undefined}
				disabled={busy || day === current}
				onclick={() => onpick(day)}>{label(day)}</button
			>
		{/each}
	</div>
</div>

<style>
	.day-picker {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 0.875rem;
		color: var(--color-text-muted);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
		gap: 0.5rem;
	}
	.chip {
		min-height: 2.75rem;
		padding: 0.4rem 0.5rem;
		font: inherit;
		font-size: 0.9375rem;
		color: var(--color-text);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-pill);
		cursor: pointer;
	}
	.chip:hover:not(:disabled) {
		border-color: var(--color-text-subtle);
	}
	.chip--today {
		border-color: var(--color-text-subtle);
	}
	.chip:disabled {
		cursor: default;
		opacity: 0.5;
	}
	.chip[aria-current='date'] {
		color: #fff;
		background: var(--color-dark);
		border-color: var(--color-dark);
		opacity: 1;
	}
</style>
