<script lang="ts">
	import BookPlus from '@lucide/svelte/icons/book-plus';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { resolve } from '$app/paths';
	import Dialog from '#components/Dialog.svelte';
	import DayPicker from '#components/plan/DayPicker.svelte';
	import { MAX_TITLE_LENGTH, type PlanEntry } from '#lib/mealPlan.js';

	let {
		entry,
		today,
		busy = false,
		onmove,
		onrename,
		onremove,
		onclose
	}: {
		entry: PlanEntry;
		today: string;
		busy?: boolean;
		onmove: (day: string) => void;
		onrename: (title: string) => void;
		onremove: () => void;
		onclose: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let title = $state(entry.title);
	const canRename = $derived(entry.kind !== 'recipe');
</script>

<Dialog open title={entry.title} {onclose}>
	{#if entry.href}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- a recipe path from the server or another site -->
		<a
			class="btn"
			href={entry.href}
			target={entry.kind === 'link' ? '_blank' : undefined}
			rel={entry.kind === 'link' ? 'noreferrer external' : undefined}
		>
			<ExternalLink size="1em" aria-hidden="true" />
			{entry.kind === 'link' ? 'Seite öffnen' : 'Rezept öffnen'}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}

	<h3>Verschieben auf</h3>
	<DayPicker start={entry.day} {today} current={entry.day} weekly {busy} onpick={onmove} />

	{#if canRename}
		<h3>{entry.kind === 'link' ? 'Titel ändern' : 'Text ändern'}</h3>
		<form
			class="row"
			onsubmit={(event) => {
				event.preventDefault();
				if (title.trim() && title.trim() !== entry.title) onrename(title.trim());
			}}
		>
			<input
				class="input name"
				bind:value={title}
				maxlength={MAX_TITLE_LENGTH}
				required
				aria-label={entry.kind === 'link' ? 'Titel' : 'Text'}
			/>
			<button type="submit" class="btn" disabled={busy}>Ändern</button>
		</form>
	{/if}

	{#if entry.kind === 'link' && entry.url}
		<a class="btn" href="{resolve('/neu')}?url={encodeURIComponent(entry.url)}">
			<BookPlus size="1em" aria-hidden="true" /> Ins Kochbuch importieren
		</a>
	{/if}

	{#snippet actions()}
		<button type="button" class="btn btn--danger" disabled={busy} onclick={onremove}>
			<Trash2 size="1em" aria-hidden="true" /> Entfernen
		</button>
	{/snippet}
</Dialog>

<style>
	h3 {
		margin: 0.5rem 0 0;
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--color-text-muted);
	}
	.name {
		flex: 1;
		min-width: 10rem;
	}
	.btn {
		align-self: flex-start;
	}
</style>
