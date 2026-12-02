<script lang="ts">
	import BringButton from '#components/BringButton.svelte';
	import { SITE_NAME } from '#lib/site.js';

	let { data } = $props();
</script>

<svelte:head>
	<title>{data.title} - {SITE_NAME}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<!-- marked up as a recipe, because that is what the import of Bring! reads -->
<div class="page page--narrow" itemscope itemtype="https://schema.org/Recipe">
	<header class="head">
		{#if data.image}
			<img class="image" itemprop="image" src={data.image} alt="" width="64" height="64" />
		{/if}
		<div>
			<h1 itemprop="name">{data.title}</h1>
			<p class="hint">
				{data.days} · für {data.servings}
				{data.servings === 1 ? 'Person' : 'Personen'}
			</p>
			<!-- the same form as on the recipe pages, whose import Bring! already reads -->
			<meta itemprop="recipeYield" content="{data.servings} Portionen" />
		</div>
	</header>

	{#if data.dishes.length}
		<p class="dishes" itemprop="description">
			{data.dishes.map(({ title }) => title).join(', ')}
		</p>
		<ul class="ingredients">
			{#each data.ingredients as ingredient, index (index)}
				<li>
					<label>
						<input type="checkbox" />
						<span itemprop="recipeIngredient">{ingredient}</span>
					</label>
				</li>
			{/each}
		</ul>
		<BringButton href={data.bringUrl} label="An Bring! senden" />
	{:else}
		<p>Für diese Tage ist nichts mit Zutaten geplant.</p>
	{/if}
</div>

<style>
	.head {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
	}
	.head p {
		margin: 0.25rem 0 0;
	}
	.image {
		flex-shrink: 0;
		width: 4rem;
		height: 4rem;
		object-fit: cover;
		border-radius: var(--radius-md);
	}
	.dishes {
		color: var(--color-text-muted);
	}
	.ingredients {
		margin: 0 0 1.5rem;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--color-border);
	}
	.ingredients li {
		border-bottom: 1px solid var(--color-border);
	}
	.ingredients label {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		cursor: pointer;
	}
	.ingredients input {
		width: 1.125rem;
		height: 1.125rem;
		accent-color: var(--color-dark);
	}
	.ingredients input:checked + span {
		color: var(--color-text-subtle);
		text-decoration: line-through;
	}
</style>
