<script lang="ts">
	import Filter from '@lucide/svelte/icons/filter';
	import type { HijriMonthSighting } from '#lib/types.ts';
	import SimpleList from '../list/SimpleList.svelte';
	import { inputCls, inp } from '../ui/classes.ts';
	import Select from '../ui/Select.svelte';
	import HijriOffsets from './HijriOffsets.svelte';
	import { FILTER_COUNTRIES, monthName } from './months.ts';

	let country = $state('');
	let year = $state('');
	let page = $state(1);

	// "2025-06-27" → "27 Jun 2025", read as a calendar date (UTC) so no timezone shifts the day.
	const gregorian = (iso: string) => {
		const d = new Date(`${iso}T00:00:00Z`);
		return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
	};
</script>

<SimpleList
	bind:page
	title="Hijri Sightings"
	unit="sighting overrides"
	singular="sighting"
	plural="sightings"
	apiPath="/api/hijri/sightings"
	slug="hijri"
	addLabel="Add Sighting"
	icon="moon"
	emptyHint="Add your first sighting override"
	filteredHint="Try different filters"
	minWidth="min-w-[640px]"
	clickable={false}
	params={{ countryCode: country, hijriYear: year }}
	{aside}
	deleteSuccess="Sighting deleted"
	deleteNote="will be permanently deleted. The system will fall back to the default country offset."
	nameOf={(s: HijriMonthSighting) => `${s.countryCode} — ${s.hijriYear}/${s.hijriMonth} ${monthName(s.hijriMonth)}`}
	columns={[
		{ label: 'Country', width: 'w-24', cell: countryCell, skeleton: 'h-4 w-8' },
		{ label: 'Hijri Month', cell: monthCell, skeleton: 'h-4 w-40' },
		{ label: 'Gregorian Start', width: 'w-40', cell: startCell, skeleton: 'h-4 w-24' },
		{ label: 'Updated', width: 'w-32', cell: updatedCell, skeleton: 'h-4 w-20' }
	]}
>
	{#snippet filters()}
		<div class="flex flex-wrap items-center gap-3">
			<Filter class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			<Select class="w-36" filter bind:value={country} onchange={() => (page = 1)} options={[{ value: '', label: 'All countries' }, ...FILTER_COUNTRIES]} />
			<input type="number" placeholder="Hijri year (e.g. 1447)" aria-label="Hijri year" bind:value={year} oninput={() => (page = 1)} class={inp('w-48 bg-card tabular-nums')} />
			{#if country || year}
				<button
					type="button"
					onclick={() => {
						country = '';
						year = '';
						page = 1;
					}}
					class="h-8 rounded-md px-2 text-[13px] text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					>Clear</button
				>
			{/if}
		</div>
	{/snippet}
</SimpleList>

{#snippet aside()}<HijriOffsets />{/snippet}

{#snippet countryCell(s: HijriMonthSighting)}<span class="text-sm font-semibold">{s.countryCode}</span>{/snippet}
{#snippet monthCell(s: HijriMonthSighting)}
	<p class="font-medium whitespace-nowrap">
		<span class="tabular-nums">{s.hijriMonth}.</span>
		{monthName(s.hijriMonth)} <span class="tabular-nums text-muted-foreground">{s.hijriYear}</span>
	</p>
	<p class="mt-0.5 text-[13px] text-muted-foreground">{s.monthNameBn}</p>
{/snippet}
{#snippet startCell(s: HijriMonthSighting)}<time datetime={s.gregorianStartDate} class="text-sm whitespace-nowrap tabular-nums">{gregorian(s.gregorianStartDate)}</time>{/snippet}
{#snippet updatedCell(s: HijriMonthSighting)}<span class="text-sm tabular-nums text-muted-foreground">{new Date(s.updatedAt).toLocaleDateString()}</span>{/snippet}
