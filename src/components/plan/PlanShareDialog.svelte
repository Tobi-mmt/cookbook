<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { enhance } from '$app/forms';
	import Dialog from '#components/Dialog.svelte';
	import type { PlanSummary } from '#lib/mealPlan.js';

	let {
		open = $bindable(false),
		plan,
		meId,
		invitations,
		form
	}: {
		open?: boolean;
		plan: PlanSummary;
		meId: string;
		invitations: { id: string; email: string | null; expiresAt: Date }[];
		form: { error?: string; link?: string; sentTo?: string | null } | null;
	} = $props();

	let confirming = $state<'leave' | 'delete' | null>(null);
	let copied = $state(false);
	const isOwner = $derived(plan.role === 'owner');
	const others = $derived(plan.members.filter(({ userId }) => userId !== meId));

	const formatDate = (date: Date) =>
		new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' }).format(new Date(date));

	const copy = async (text: string) => {
		await navigator.clipboard.writeText(text).catch(() => {});
		copied = true;
	};
</script>

<Dialog bind:open title="Wochenplan teilen" onclose={() => (confirming = null)}>
	{#if confirming}
		<p>
			{#if confirming === 'delete'}
				Der Wochenplan wird mit allen Einträgen gelöscht{others.length
					? ', auch für alle anderen Mitglieder'
					: ''}.
			{:else}
				Du siehst den Wochenplan dann nicht mehr. Deine Einträge bleiben darin.
			{/if}
		</p>
		<form method="POST" action="?/{confirming}" class="row end">
			<input type="hidden" name="planId" value={plan.id} />
			<button type="button" class="btn btn--quiet" onclick={() => (confirming = null)}
				>Abbrechen</button
			>
			<button type="submit" class="btn btn--danger"
				>{confirming === 'delete' ? 'Plan löschen' : 'Plan verlassen'}</button
			>
		</form>
	{:else}
		<p class="hint">
			Wer eingeladen ist, sieht euren Wochenplan und kann ihn bearbeiten. Für alle anderen bleibt er
			unsichtbar.
		</p>
		{#if form?.error}<p class="message message--error" role="alert">{form.error}</p>{/if}

		<ul class="members">
			{#each plan.members as member (member.userId)}
				<li>
					<span>
						{member.name}{member.userId === meId ? ' (du)' : ''}
						<span class="role">{member.role === 'owner' ? 'Besitzer' : 'Mitglied'}</span>
					</span>
					{#if isOwner && member.userId !== meId}
						<form method="POST" action="?/remove" use:enhance>
							<input type="hidden" name="planId" value={plan.id} />
							<input type="hidden" name="userId" value={member.userId} />
							<button type="submit" class="btn btn--quiet btn--danger">Entfernen</button>
						</form>
					{/if}
				</li>
			{/each}
			{#each invitations as invitation (invitation.id)}
				<li>
					<span>
						Offene Einladung{invitation.email ? ` an ${invitation.email}` : ''}
						<span class="role">bis {formatDate(invitation.expiresAt)}</span>
					</span>
					<form method="POST" action="?/revoke" use:enhance>
						<input type="hidden" name="planId" value={plan.id} />
						<input type="hidden" name="id" value={invitation.id} />
						<button type="submit" class="btn btn--quiet btn--danger">Widerrufen</button>
					</form>
				</li>
			{/each}
		</ul>

		{#if form?.link}
			<div class="message link">
				{#if form.sentTo}<p>Die Einladung ist per Mail an {form.sentTo} unterwegs.</p>{/if}
				<code>{form.link}</code>
				<button type="button" class="btn" onclick={() => copy(form!.link!)}>
					<Copy size="1em" aria-hidden="true" />
					{copied ? 'Kopiert' : 'Link kopieren'}
				</button>
			</div>
		{:else}
			<form method="POST" action="?/invite" use:enhance>
				<input type="hidden" name="planId" value={plan.id} />
				<button type="submit" class="btn btn--primary">
					<UserPlus size="1em" aria-hidden="true" /> Einladungslink erstellen
				</button>
			</form>
		{/if}
		<form method="POST" action="?/invite" class="row" use:enhance>
			<input type="hidden" name="planId" value={plan.id} />
			<input
				class="input email"
				type="email"
				name="email"
				placeholder="Per E-Mail einladen"
				aria-label="E-Mail-Adresse der Person"
				required
			/>
			<button type="submit" class="btn">Senden</button>
		</form>
		<p class="hint">Ein Link gilt 7 Tage, kann mehrfach benutzt und widerrufen werden.</p>

		<div class="row leave">
			{#if others.length}
				<button
					type="button"
					class="btn btn--quiet btn--danger"
					onclick={() => (confirming = 'leave')}>Plan verlassen</button
				>
			{/if}
			{#if isOwner}
				<button
					type="button"
					class="btn btn--quiet btn--danger"
					onclick={() => (confirming = 'delete')}>Plan löschen</button
				>
			{/if}
		</div>
	{/if}
</Dialog>

<style>
	.members {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--color-border);
	}
	.members li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 3rem;
		border-bottom: 1px solid var(--color-border);
	}
	.role {
		margin-left: 0.5rem;
		font-size: 0.8125rem;
		color: var(--color-text-subtle);
	}
	.email {
		flex: 1;
		min-width: 10rem;
	}
	.link {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
	}
	.link code {
		overflow-wrap: anywhere;
	}
	.end {
		justify-content: flex-end;
	}
	.leave {
		margin-top: 0.5rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-border);
	}
</style>
