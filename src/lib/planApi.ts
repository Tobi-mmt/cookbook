import type { PlanEntry } from './mealPlan';

/** The calls of the week planner in the browser, see `src/routes/api/wochenplan` */

const send = async <T>(path: string, method: string, body?: unknown): Promise<T> => {
	const response = await fetch(path, {
		method,
		headers: body === undefined ? undefined : { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	if (!response.ok) {
		const message = (await response.json().catch(() => null))?.message;
		throw new Error(message ?? 'Das hat nicht geklappt. Versuche es noch einmal.');
	}
	return response.status === 204 ? (undefined as T) : response.json();
};

export const addPlanEntry = (body: {
	planId?: string | null;
	day: string;
	recipeId?: string;
	text?: string;
}) =>
	send<{ planId: string; entry: PlanEntry | null }>('/api/wochenplan/eintraege', 'POST', {
		...body,
		planId: body.planId ?? undefined
	});

export const updatePlanEntry = (id: string, changes: { day?: string; title?: string }) =>
	send<{ entry: PlanEntry | null }>(`/api/wochenplan/eintraege/${id}`, 'PATCH', changes);

export const removePlanEntry = (id: string) =>
	send<void>(`/api/wochenplan/eintraege/${id}`, 'DELETE');

export const restorePlanEntry = (id: string) =>
	send<{ entry: PlanEntry | null }>(`/api/wochenplan/eintraege/${id}/wiederherstellen`, 'POST');
