<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import LogOut from '@lucide/svelte/icons/log-out';
	import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
	import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
	import { page } from '$app/state';
	import LocaleSwitcher from '#lib/components/layout/LocaleSwitcher.svelte';
	import { localePath, useT } from '#lib/i18n/use-t.svelte.ts';
	import { cn } from '#lib/utils.ts';
	import { auth } from '../auth.svelte.ts';
	import { NAV_GROUPS } from './nav.ts';

	interface Props {
		/** Icon-only rail (desktop, collapsed). */
		collapsed?: boolean;
		dark: boolean;
		ontheme: () => void;
		ontoggle?: () => void;
		onnavigate?: () => void;
	}
	let { collapsed = false, dark, ontheme, ontoggle, onnavigate }: Props = $props();

	const t = useT('AdminNav');
	const site = $derived(localePath('/'));
	// Focus shows at once (no transition on the ring), inset so it never clips against the panel's edge.
	const ring = cn('outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring');
	const iconBtn = cn(
		'grid size-8 shrink-0 place-items-center rounded-md text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent/70 disabled:pointer-events-none disabled:opacity-50',
		ring
	);
</script>

<div class={cn('flex h-14 shrink-0 items-center border-b border-sidebar-border', collapsed ? 'justify-center px-2' : 'gap-2.5 px-3')}>
	<a
		href={site}
		target="_blank"
		rel="noopener noreferrer"
		aria-label="Open Islami Jindegi website in a new tab"
		title="Open Islami Jindegi website"
		class={cn('grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-[13px] font-bold text-sidebar-primary-foreground', ring)}>IJ</a
	>
	{#if !collapsed}
		<a href={site} target="_blank" rel="noopener noreferrer" aria-label="Open Islami Jindegi website in a new tab" class={cn('min-w-0 flex-1 rounded-md', ring)}>
			<span class="block truncate text-[15px] font-semibold leading-snug text-sidebar-accent-foreground">{t('brand')}</span>
			<span class="block text-[13px] leading-snug text-sidebar-foreground/70">{t('brandSub')}</span>
		</a>
		{#if ontoggle}<button type="button" onclick={ontoggle} aria-label={t('collapseSidebar')} title={t('collapseSidebar')} class={iconBtn}><PanelLeftClose class="size-4" /></button
			>{/if}
	{/if}
</div>

{#if collapsed && ontoggle}
	<div class="flex justify-center pt-2">
		<button type="button" onclick={ontoggle} aria-label={t('expandSidebar')} title={t('expandSidebar')} class={iconBtn}><PanelLeftOpen class="size-4" /></button>
	</div>
{/if}

<nav aria-label={t('navigation')} class={cn('flex flex-1 flex-col overflow-y-auto py-2', collapsed ? 'px-2' : 'px-2.5')}>
	{#each NAV_GROUPS as section, i (section.group ?? 'top')}
		{#if section.group}
			{#if collapsed}
				<div class="mx-2 my-2 h-px bg-sidebar-border" role="presentation"></div>
			{:else}
				<p class="px-2.5 pb-1 pt-4 text-[13px] font-medium text-sidebar-foreground/60">{t(section.group)}</p>
			{/if}
		{/if}
		<ul class={cn('flex flex-col gap-px', i === 0 && !collapsed && 'pt-1')}>
			{#each section.items as item (item.href)}
				{@const href = localePath(item.href)}
				{@const active = 'exact' in item ? page.url.pathname === href : page.url.pathname.startsWith(href)}
				{@const label = t(item.key)}
				<li>
					<a
						{href}
						onclick={onnavigate}
						title={collapsed ? label : undefined}
						aria-label={collapsed ? label : undefined}
						aria-current={active ? 'page' : undefined}
						class={cn(
							'relative flex h-9 items-center rounded-md text-[15px] transition-colors',
							collapsed ? 'justify-center' : 'gap-3 px-2.5',
							active
								? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary'
								: 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground active:bg-sidebar-accent',
							ring
						)}
					>
						<item.icon class={cn('size-4 shrink-0', active ? 'text-sidebar-primary' : 'text-sidebar-foreground/60')} />
						{#if !collapsed}<span class="truncate">{label}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/each}
</nav>

<div class={cn('shrink-0 border-t border-sidebar-border', collapsed ? 'flex flex-col items-center gap-1 py-2' : 'flex items-center gap-1 px-2.5 py-2')}>
	{#if !collapsed}<LocaleSwitcher class="mr-auto border-sidebar-border" />{/if}
	<button type="button" onclick={ontheme} aria-label={dark ? t('switchToLight') : t('switchToDark')} title={dark ? t('lightMode') : t('darkMode')} class={iconBtn}>
		{#if dark}<Sun class="size-4" />{:else}<Moon class="size-4" />{/if}
	</button>
	<button type="button" onclick={auth.clear} aria-label={t('signOut')} title={t('signOut')} class={iconBtn}><LogOut class="size-4" /></button>
	{#if collapsed}<p class="pt-1 text-[13px] text-sidebar-foreground/60">v1</p>{/if}
</div>
