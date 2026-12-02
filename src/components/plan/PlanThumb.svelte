<script lang="ts">
	import Link from '@lucide/svelte/icons/link';
	import type { PlanEntry } from '#lib/mealPlan.js';

	let { entry }: { entry: PlanEntry } = $props();

	let failed = $state(false);
</script>

<!-- A small square: the photo of a recipe or the preview of a link, otherwise a quiet area in
	the color of the category -->
<span
	class="thumb"
	style:background-color={entry.color ? `${entry.color}33` : undefined}
	style:background-image={entry.image?.placeholder ? `url(${entry.image.placeholder})` : undefined}
	aria-hidden="true"
>
	{#if entry.image && !failed}
		<img src={entry.image.src} alt="" loading="lazy" onerror={() => (failed = true)} />
	{:else if entry.kind === 'link'}
		<Link size="1em" />
	{/if}
</span>

<style>
	.thumb {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 3rem;
		height: 3rem;
		overflow: hidden;
		color: var(--color-text-subtle);
		background: var(--color-surface-muted) center / cover;
		border-radius: var(--radius-md);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
