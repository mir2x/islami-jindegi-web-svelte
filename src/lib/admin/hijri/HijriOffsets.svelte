<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { onMount } from 'svelte';
	import type { HijriCountryOffset } from '#lib/types.ts';
	import { ApiError, api } from '../api.ts';
	import { toast } from '../toast.svelte.ts';
	import Button from '../ui/Button.svelte';
	import ConfirmDialog from '../ui/ConfirmDialog.svelte';
	import { inp } from '../ui/classes.ts';
	import Skeleton from '../ui/Skeleton.svelte';

	const MIN = -3;
	const MAX = 3;

	let rows = $state<HijriCountryOffset[]>([]);
	let loading = $state(true);
	let newCode = $state('');
	let newDays = $state('1');
	let busy = $state(false);
	let removing = $state<HijriCountryOffset | null>(null);
	// Edited-but-unsaved values, by country code.
	let draft = $state<Record<string, string>>({});

	async function load() {
		try {
			const res = await api.get<{ data: HijriCountryOffset[] }>('/api/hijri/offsets');
			rows = res.data;
			draft = {};
		} catch {
			toast.error('Could not load country offsets');
		} finally {
			loading = false;
		}
	}
	onMount(load);

	/** Parses the offset field; null when it is not a whole number in range. */
	function parseDays(value: string): number | null {
		const n = Number(value);
		return value.trim() !== '' && Number.isInteger(n) && n >= MIN && n <= MAX ? n : null;
	}

	async function save(code: string, value: string) {
		const days = parseDays(value);
		if (days === null) return toast.error(`Offset must be a whole number from ${MIN} to ${MAX}`);
		busy = true;
		try {
			await api.put(`/api/hijri/offsets/${code}`, { offsetDays: days });
			toast.success(`${code} offset saved`);
			await load();
		} catch (err) {
			toast.error(err instanceof ApiError ? err.message : 'Could not save the offset');
		} finally {
			busy = false;
		}
	}

	async function add(e: SubmitEvent) {
		e.preventDefault();
		const code = newCode.trim().toUpperCase();
		if (!/^[A-Z]{2}$/.test(code)) return toast.error('Country code must be two letters, e.g. TR');
		if (rows.some((r) => r.countryCode === code)) return toast.error(`${code} already has an offset: edit it in the list`);
		await save(code, newDays);
		newCode = '';
	}

	async function remove() {
		if (!removing) return;
		busy = true;
		try {
			await api.delete(`/api/hijri/offsets/${removing.countryCode}`);
			toast.success(`${removing.countryCode} offset removed`);
			removing = null;
			await load();
		} catch {
			toast.error('Could not remove the offset');
		} finally {
			busy = false;
		}
	}
</script>

<section aria-labelledby="hijri-offsets-title" class="rounded-xl border bg-card">
	<header class="border-b px-4 py-3.5">
		<h2 id="hijri-offsets-title" class="text-base font-semibold">Country Offsets</h2>
		<p class="mt-1 text-[13px] leading-relaxed text-muted-foreground">
			Days a country's Hijri months start after the Saudi (Umm al-Qura) calendar when no sighting is recorded for that month. A country with no row follows Saudi exactly. The app
			keeps a copy and refreshes it daily.
		</p>
	</header>

	{#if loading}
		<ul class="divide-y divide-border/60" aria-busy="true">
			{#each { length: 3 } as _, i (i)}
				<li class="flex items-center gap-3 px-4 py-2.5"><Skeleton class="h-4 w-8" /><Skeleton class="h-8 w-16" /><Skeleton class="h-4 w-10" /></li>
			{/each}
		</ul>
	{:else}
		<ul class="divide-y divide-border/60">
			{#each rows as row (row.countryCode)}
				{@const value = draft[row.countryCode] ?? String(row.offsetDays)}
				{@const dirty = value !== String(row.offsetDays)}
				<li class="flex min-h-13 items-center gap-3 px-4 py-2">
					<span class="w-8 text-sm font-semibold">{row.countryCode}</span>
					<input
						type="number"
						min={MIN}
						max={MAX}
						step="1"
						aria-label={`${row.countryCode} offset in days`}
						{value}
						oninput={(e) => (draft[row.countryCode] = e.currentTarget.value)}
						class={inp('w-16 tabular-nums')}
					/>
					<span class="text-[13px] text-muted-foreground">days</span>
					<div class="ml-auto flex items-center gap-1">
						{#if dirty}<Button size="sm" disabled={busy} onclick={() => save(row.countryCode, value)}>Save</Button>{/if}
						<Button
							size="icon"
							variant="ghost"
							disabled={busy}
							onclick={() => (removing = row)}
							aria-label={`Remove ${row.countryCode}`}
							title="Remove"
							class="text-muted-foreground hover:text-destructive"><Trash2 class="size-4" /></Button
						>
					</div>
				</li>
			{:else}
				<li class="px-4 py-6 text-sm text-muted-foreground">No offsets: every country follows the Saudi calendar.</li>
			{/each}
		</ul>

		<form onsubmit={add} class="flex flex-wrap items-center gap-2 border-t bg-muted/30 px-4 py-3">
			<input
				value={newCode}
				oninput={(e) => (newCode = e.currentTarget.value.toUpperCase().slice(0, 2))}
				placeholder="Code (e.g. TR)"
				aria-label="Country code"
				class={inp('w-32 bg-card')}
			/>
			<input type="number" min={MIN} max={MAX} step="1" bind:value={newDays} aria-label="Offset in days" class={inp('w-14 bg-card tabular-nums')} />
			<span class="text-[13px] text-muted-foreground">days</span>
			<Button type="submit" variant="outline" disabled={busy} class="ml-auto">Add country</Button>
		</form>
	{/if}
</section>

<ConfirmDialog open={removing !== null} title="Remove offset" {busy} confirmLabel="Remove" busyLabel="Removing..." onconfirm={remove} oncancel={() => (removing = null)}>
	{#if removing}
		{removing.countryCode} will follow the Saudi calendar for months with no recorded sighting.
	{/if}
</ConfirmDialog>
