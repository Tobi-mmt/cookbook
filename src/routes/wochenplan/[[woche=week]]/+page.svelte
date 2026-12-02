<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Plus from '@lucide/svelte/icons/plus';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PlanEntryDialog from '#components/plan/PlanEntryDialog.svelte';
	import PlanEntryInput from '#components/plan/PlanEntryInput.svelte';
	import PlanShareDialog from '#components/plan/PlanShareDialog.svelte';
	import PlanShoppingDialog from '#components/plan/PlanShoppingDialog.svelte';
	import PlanThumb from '#components/plan/PlanThumb.svelte';
	import { me } from '#lib/me.svelte.js';
	import { parseLink, type PlanEntry, type PlanSummary } from '#lib/mealPlan.js';
	import {
		addPlanEntry,
		removePlanEntry,
		restorePlanEntry,
		updatePlanEntry
	} from '#lib/planApi.js';
	import { SITE_NAME } from '#lib/site.js';
	import { formatDay, formatWeek, formatWeekday, localToday, weekDays } from '#lib/week.js';

	type Data =
		| { signedIn: false }
		| {
				signedIn: true;
				me: { id: string };
				plans: PlanSummary[];
				plan: PlanSummary | null;
				invitations: { id: string; email: string | null; expiresAt: Date }[];
				entries: PlanEntry[];
				today: string;
				week: {
					start: string;
					param: string;
					previous: string;
					next: string;
					isCurrent: boolean;
				};
		  };

	let {
		data,
		form
	}: {
		data: Data;
		form: { error?: string; link?: string; sentTo?: string | null } | null;
	} = $props();

	/** the entries of the server, changed right away by the person and replaced on every load */
	let entries = $derived(data.signedIn ? data.entries : []);
	// svelte-ignore state_referenced_locally
	let today = $state(data.signedIn ? data.today : '');
	let adding = $state<string | null>(null);
	let editing = $state<PlanEntry | null>(null);
	let sharing = $state(false);
	let shopping = $state(false);
	let busy = $state(false);
	let toast = $state<{ message: string; undo?: () => void } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	let counter = 0;

	const planId = $derived(data.signedIn ? (data.plan?.id ?? null) : null);

	/** the days of the shopping list: from today on in this week, all days of later weeks */
	const shoppingRange = $derived.by(() => {
		if (!data.signedIn || !planId) return null;
		const days = weekDays(data.week.start);
		const from = days[0] > today ? days[0] : today;
		const to = days[6];
		const planned = entries.some(
			({ id, day }) => day >= from && day <= to && !id.startsWith('neu-')
		);
		return from <= to && planned ? { from, to } : null;
	});

	const notify = (message: string, undo?: () => void) => {
		toast = { message, undo };
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 6000);
	};

	onMount(() => {
		// the server knows the day in Germany, the browser the one where the person is
		today = localToday();
		// what others planned meanwhile appears when the tab comes back
		const refresh = () => {
			if (document.visibilityState === 'visible' && !adding && !editing && !sharing && !shopping) {
				invalidateAll();
			}
		};
		document.addEventListener('visibilitychange', refresh);
		return () => document.removeEventListener('visibilitychange', refresh);
	});

	const add = async (day: string, value: { recipeId?: string; text?: string; title: string }) => {
		const link = value.text ? parseLink(value.text) : null;
		const placeholder: PlanEntry = {
			id: `neu-${++counter}`,
			day,
			kind: value.recipeId ? 'recipe' : link ? 'link' : 'note',
			title: value.title,
			href: null,
			detail: null,
			image: null,
			color: null,
			available: true,
			url: link
		};
		entries = [...entries, placeholder];
		try {
			const result = await addPlanEntry({ planId, day, ...value });
			entries = entries.flatMap((entry) =>
				entry.id === placeholder.id ? (result.entry ? [result.entry] : []) : [entry]
			);
			if (!planId) {
				// the first entry created the plan
				await me.refresh();
				await invalidateAll();
			}
		} catch (error) {
			entries = entries.filter((entry) => entry.id !== placeholder.id);
			notify((error as Error).message);
		}
	};

	const replace = (updated: PlanEntry | null, id: string) => {
		entries = updated
			? entries.map((entry) => (entry.id === id ? updated : entry))
			: entries.filter((entry) => entry.id !== id);
	};

	const move = async (entry: PlanEntry, day: string) => {
		busy = true;
		try {
			const { entry: moved } = await updatePlanEntry(entry.id, { day });
			editing = null;
			// entries of another week disappear from this one
			replace(
				moved && weekDays(data.signedIn ? data.week.start : '').includes(moved.day) ? moved : null,
				entry.id
			);
			notify(`Auf ${formatWeekday(day)}, ${formatDay(day).slice(3)} verschoben.`);
		} catch (error) {
			notify((error as Error).message);
		} finally {
			busy = false;
		}
	};

	const rename = async (entry: PlanEntry, title: string) => {
		busy = true;
		try {
			const { entry: renamed } = await updatePlanEntry(entry.id, { title });
			replace(renamed, entry.id);
			editing = null;
		} catch (error) {
			notify((error as Error).message);
		} finally {
			busy = false;
		}
	};

	const remove = async (entry: PlanEntry) => {
		busy = true;
		try {
			await removePlanEntry(entry.id);
			editing = null;
			replace(null, entry.id);
			notify(`„${entry.title}“ entfernt.`, async () => {
				toast = null;
				try {
					const { entry: restored } = await restorePlanEntry(entry.id);
					if (restored) entries = [...entries, restored];
				} catch (error) {
					notify((error as Error).message);
				}
			});
		} catch (error) {
			notify((error as Error).message);
		} finally {
			busy = false;
		}
	};
</script>

<svelte:head>
	<title>Wochenplan - {SITE_NAME}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if !data.signedIn}
	<div class="page page--narrow">
		<h1>Wochenplan</h1>
		<div class="stack">
			<p>
				Plane, was es in der Woche zu essen gibt: Rezepte aus deinen Kochbüchern oder denen anderer,
				Links aus dem Internet oder einfach ein paar Worte wie „Reste“.
			</p>
			<p class="hint">
				Der Wochenplan ist nur für dich sichtbar und für die Menschen, die du einlädst.
			</p>
			<a
				class="btn btn--primary btn--block"
				href="{resolve('/anmelden')}?weiter={encodeURIComponent(page.url.pathname)}"
				>Anmelden oder registrieren</a
			>
		</div>
	</div>
{:else}
	{@render planner(data)}
{/if}

{#snippet planner(data: Extract<Data, { signedIn: true }>)}
	{@const planQuery =
		data.plan && data.plans.length > 1 && data.plan.id !== data.plans[0].id
			? `?plan=${data.plan.id}`
			: ''}
	{@const others = data.plan?.members.filter(({ userId }) => userId !== data.me.id) ?? []}
	<div class="page planner">
		<header class="head">
			<div>
				<h1>Wochenplan</h1>
				{#if others.length}
					<p class="with">mit {others.map(({ name }) => name).join(', ')}</p>
				{/if}
			</div>
			{#if data.plan}
				<div class="head-actions">
					{#if shoppingRange}
						<button
							type="button"
							class="btn"
							title="Einkaufsliste"
							onclick={() => (shopping = true)}
						>
							<ShoppingCart size="1em" aria-hidden="true" />
							<span class="label">Einkaufsliste</span>
						</button>
					{/if}
					<button type="button" class="btn" title="Teilen" onclick={() => (sharing = true)}>
						<UserPlus size="1em" aria-hidden="true" /> <span class="label">Teilen</span>
					</button>
				</div>
			{/if}
		</header>

		{#if data.plans.length > 1}
			<nav class="plans" aria-label="Wochenpläne">
				{#each data.plans as plan, index (plan.id)}
					<a
						href="{resolve('/wochenplan/[[woche=week]]', { woche: data.week.param })}{index === 0
							? ''
							: `?plan=${plan.id}`}"
						aria-current={plan.id === data.plan?.id ? 'page' : undefined}>{plan.label}</a
					>
				{/each}
			</nav>
		{/if}

		<nav class="week" aria-label="Woche">
			<a
				class="btn btn--quiet btn--icon"
				href="{resolve('/wochenplan/[[woche=week]]', { woche: data.week.previous })}{planQuery}"
				aria-label="Vorige Woche"><ChevronLeft size="1.2em" aria-hidden="true" /></a
			>
			<span class="week-label">{formatWeek(data.week.start)}</span>
			<a
				class="btn btn--quiet btn--icon"
				href="{resolve('/wochenplan/[[woche=week]]', { woche: data.week.next })}{planQuery}"
				aria-label="Nächste Woche"><ChevronRight size="1.2em" aria-hidden="true" /></a
			>
		</nav>
		{#if !data.week.isCurrent}
			<p class="current">
				<a href="{resolve('/wochenplan/[[woche=week]]', {})}{planQuery}">Diese Woche</a>
			</p>
		{/if}

		{#if !data.plan && !entries.length}
			<p class="hint intro">
				Plane deine Woche: Rezepte, Links oder einfach ein paar Worte. Rezepte kannst du auch direkt
				am Rezept mit „Einplanen“ eintragen.
			</p>
		{/if}

		<ol class="days">
			{#each weekDays(data.week.start) as day (day)}
				{@const dayEntries = entries.filter((entry) => entry.day === day)}
				<li class="day" class:day--past={day < today} class:day--today={day === today}>
					<h2>
						{formatDay(day)}
						{#if day === today}<span class="today">Heute</span>{/if}
					</h2>
					{#if dayEntries.length}
						<ul class="entries">
							{#each dayEntries as entry (entry.id)}
								<li class="entry" class:entry--pending={entry.id.startsWith('neu-')}>
									<PlanThumb {entry} />
									<span class="text">
										{#if entry.href && entry.available}
											<!-- eslint-disable svelte/no-navigation-without-resolve -- a recipe path from the server or another site -->
											<a
												class="title"
												href={entry.href}
												target={entry.kind === 'link' ? '_blank' : undefined}
												rel={entry.kind === 'link' ? 'noreferrer external' : undefined}
												>{entry.title}</a
											>
											<!-- eslint-enable svelte/no-navigation-without-resolve -->
										{:else}
											<span class="title">{entry.title}</span>
										{/if}
										{#if !entry.available}
											<span class="detail">nicht mehr verfügbar</span>
										{:else if entry.detail}
											<span class="detail">{entry.detail}</span>
										{/if}
									</span>
									<button
										type="button"
										class="btn btn--quiet btn--icon"
										aria-label="{entry.title} bearbeiten"
										disabled={entry.id.startsWith('neu-')}
										onclick={() => (editing = entry)}
										><Ellipsis size="1.1em" aria-hidden="true" /></button
									>
								</li>
							{/each}
						</ul>
					{/if}
					{#if adding === day}
						<PlanEntryInput
							label="Für {formatWeekday(day)} eintragen"
							onsubmit={(value) => add(day, value)}
							onclose={() => (adding = null)}
						/>
					{:else}
						<button type="button" class="add" onclick={() => (adding = day)}>
							<Plus size="1em" aria-hidden="true" /> Eintragen
						</button>
					{/if}
				</li>
			{/each}
		</ol>
	</div>

	{#if editing}
		<PlanEntryDialog
			entry={editing}
			{today}
			{busy}
			onmove={(day) => move(editing!, day)}
			onrename={(title) => rename(editing!, title)}
			onremove={() => remove(editing!)}
			onclose={() => (editing = null)}
		/>
	{/if}

	{#if data.plan}
		<PlanShareDialog
			bind:open={sharing}
			plan={data.plan}
			meId={data.me.id}
			invitations={data.invitations}
			{form}
		/>
	{/if}

	{#if shopping && planId && shoppingRange}
		<PlanShoppingDialog
			{planId}
			from={shoppingRange.from}
			to={shoppingRange.to}
			onclose={() => (shopping = false)}
		/>
	{/if}
{/snippet}

{#if toast}
	<div class="toast" role="status">
		<span>{toast.message}</span>
		{#if toast.undo}
			<button type="button" onclick={toast.undo}>Rückgängig</button>
		{/if}
	</div>
{/if}

<style>
	.planner {
		max-width: 36rem;
	}
	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
	}
	.head h1 {
		margin-bottom: 0.25rem;
	}
	.head-actions {
		display: flex;
		gap: 0.5rem;
	}
	/* on phones only the icons, the title of the button names them */
	@media (max-width: 30rem) {
		.head-actions .label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.head-actions .btn {
			min-width: 2.75rem;
			padding-inline: 0.75rem;
		}
	}
	.with {
		margin: 0;
		font-size: 0.9375rem;
		color: var(--color-text-muted);
	}
	.plans {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		width: fit-content;
		margin-top: 1.25rem;
		padding: 0.25rem;
		background: var(--color-surface-muted);
		border-radius: var(--radius-pill);
	}
	.plans a {
		padding: 0.35rem 1rem;
		font-size: 0.9375rem;
		color: var(--color-text-muted);
		text-decoration: none;
		border-radius: var(--radius-pill);
	}
	.plans a[aria-current='page'] {
		color: var(--color-text);
		background: var(--color-surface);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
	}
	.week {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-top: 1.5rem;
	}
	.week-label {
		font-size: 0.9375rem;
		color: var(--color-text-muted);
	}
	.current {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
		text-align: center;
	}
	.current a {
		color: var(--color-text-muted);
	}
	.intro {
		margin-top: 1.5rem;
	}
	.days {
		margin: 1rem 0 0;
		padding: 0;
		list-style: none;
	}
	.day {
		padding: 1rem 0 0.75rem;
		border-bottom: 1px solid var(--color-border);
	}
	.day h2 {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin: 0 0 0.5rem;
		font-size: 1rem;
		font-weight: 700;
	}
	.day--past h2,
	.day--past .entry {
		color: var(--color-text-subtle);
	}
	.day--past .entry :global(.thumb) {
		opacity: 0.6;
	}
	.today {
		padding: 0.1rem 0.6rem;
		font-size: 0.75rem;
		font-weight: 400;
		color: #fff;
		background: var(--color-dark);
		border-radius: var(--radius-pill);
	}
	.entries {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.entry {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.35rem 0;
	}
	.entry--pending {
		opacity: 0.5;
	}
	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}
	.title {
		overflow-wrap: anywhere;
		color: inherit;
		text-decoration: none;
	}
	a.title:hover {
		text-decoration: underline;
	}
	.detail {
		overflow: hidden;
		font-size: 0.8125rem;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--color-text-subtle);
	}
	.add {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.5rem;
		padding: 0;
		font: inherit;
		font-size: 0.9375rem;
		color: var(--color-text-subtle);
		background: none;
		border: none;
		cursor: pointer;
	}
	.add:hover {
		color: var(--color-text);
	}
	.toast {
		position: fixed;
		bottom: 1.5rem;
		left: 50%;
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 1rem;
		max-width: calc(100vw - 2rem);
		padding: 0.6rem 1.1rem;
		font-size: 0.9375rem;
		color: #fff;
		background: var(--color-dark);
		border-radius: var(--radius-pill);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
		transform: translateX(-50%);
	}
	.toast button {
		padding: 0;
		font: inherit;
		font-weight: 700;
		color: #fff;
		background: none;
		border: none;
		cursor: pointer;
	}
</style>
