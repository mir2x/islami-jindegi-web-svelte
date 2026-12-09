<script lang="ts">
	import Menu from '@lucide/svelte/icons/menu';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import { page } from '$app/state';
	import { onMount, type Snippet } from 'svelte';
	import { localePath, useT } from '#lib/i18n/use-t.svelte.ts';
	import { StoredValue } from '#lib/storage/stored.svelte.ts';
	import { cn } from '#lib/utils.ts';
	import { auth } from '../auth.svelte.ts';
	import { trackNavigation } from '../navigate.ts';
	import Toaster from '../ui/Toaster.svelte';
	import NavPanel from './NavPanel.svelte';
	import SignIn from './SignIn.svelte';

	let { children }: { children: Snippet } = $props();

	trackNavigation();

	const t = useT('AdminNav');
	// Own light/dark preference, independent of the public site's `ij-theme`; defaults to dark.
	const themePref = new StoredValue('ij-admin-theme', 'dark', { bare: true });
	const sidebarPref = new StoredValue('ij-admin-sidebar', 'expanded', { bare: true });

	const dark = $derived(themePref.current !== 'light');
	const collapsed = $derived(sidebarPref.current === 'collapsed');
	let mobileOpen = $state(false);

	const toggleTheme = () => themePref.set(dark ? 'light' : 'dark');
	const toggleCollapsed = () => sidebarPref.set(collapsed ? 'expanded' : 'collapsed');

	// `admin` scopes the dashboard-only tokens; the public theme is restored when leaving.
	onMount(() => {
		document.documentElement.classList.add('admin');
		return () => {
			document.documentElement.classList.remove('admin', 'dark');
			try {
				if (localStorage.getItem('ij-theme') === 'dark') document.documentElement.classList.add('dark');
			} catch {
				/* ignore */
			}
		};
	});
	$effect(() => {
		document.documentElement.classList.toggle('dark', dark);
	});
	// Close the drawer when the route changes.
	$effect(() => {
		void page.url.pathname;
		mobileOpen = false;
	});

	const site = $derived(localePath('/'));
	const ring = cn('outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring');
	const iconBtn = cn(
		'grid size-9 shrink-0 place-items-center rounded-md text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent/70 disabled:pointer-events-none disabled:opacity-50',
		ring
	);
</script>

<!-- Real enforcement lives in the API's [Authorize] attributes: this only decides whether to show the dashboard chrome. -->
{#if !auth.token}
	<SignIn />
{:else}
	<div class="flex h-screen bg-background">
		<aside class={cn('hidden md:flex flex-col shrink-0 bg-sidebar border-r border-sidebar-border', collapsed ? 'w-16' : 'w-60')}>
			<NavPanel {collapsed} {dark} ontheme={toggleTheme} ontoggle={toggleCollapsed} />
		</aside>

		{#if mobileOpen}
			<div class="fixed inset-0 z-50 md:hidden">
				<button type="button" tabindex="-1" aria-label="Close menu" class="absolute inset-0 bg-background/70" onclick={() => (mobileOpen = false)}></button>
				<aside
					class="absolute inset-y-0 left-0 flex w-64 flex-col bg-sidebar border-r border-sidebar-border motion-safe:animate-in motion-safe:slide-in-from-left motion-safe:duration-200"
				>
					<NavPanel {dark} ontheme={toggleTheme} onnavigate={() => (mobileOpen = false)} />
				</aside>
			</div>
		{/if}

		<div class="flex flex-1 flex-col min-w-0 min-h-0">
			<div class="md:hidden flex items-center gap-2.5 h-14 px-3 border-b border-sidebar-border bg-sidebar shrink-0">
				<button type="button" onclick={() => (mobileOpen = true)} aria-label={t('openMenu')} class={iconBtn}><Menu class="size-5" /></button>
				<a
					href={site}
					target="_blank"
					rel="noopener noreferrer"
					aria-label="Open Islami Jindegi website in a new tab"
					class={cn('grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-[13px] font-bold text-sidebar-primary-foreground', ring)}>IJ</a
				>
				<a href={site} target="_blank" rel="noopener noreferrer" class={cn('min-w-0 truncate rounded-md text-[15px] font-semibold text-sidebar-accent-foreground', ring)}
					>{t('brand')} <span class="font-normal text-sidebar-foreground/70">{t('brandSub')}</span></a
				>
				<button type="button" onclick={toggleTheme} aria-label={dark ? t('switchToLight') : t('switchToDark')} class={cn(iconBtn, 'ml-auto')}>
					{#if dark}<Sun class="size-5" />{:else}<Moon class="size-5" />{/if}
				</button>
			</div>
			<!-- scrollbar-gutter keeps a short loading state from shifting the page sideways when rows land. -->
			<main class="flex-1 overflow-auto [scrollbar-gutter:stable]">{@render children()}</main>
		</div>
	</div>
{/if}
<Toaster />
