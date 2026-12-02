<script lang="ts">
	let { href, label = 'Auf die Einkaufsliste' }: { href: string; label?: string } = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the import of Bring! or our redirect to it -->
<a class="bring-button" {href} target="_blank" rel="noreferrer">
	<img src="/bring.svg" alt="" width="20" height="27" />
	<span>{label}</span>
</a>

<style>
	.bring-button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		min-height: 44px;
		padding: 0.5rem 1rem;
		font-size: 0.9rem;
		color: #fff;
		text-decoration: none;
		background: var(--color-dark);
		border-radius: var(--radius-md);
		transition: opacity 0.2s ease-in-out;
	}
	.bring-button:hover {
		opacity: 0.85;
	}
</style>
