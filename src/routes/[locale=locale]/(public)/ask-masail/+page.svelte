<script lang="ts">
	import { useT } from '#lib/i18n/use-t.svelte.ts';
	import AskForm from '#lib/modules/masail/AskForm.svelte';

	let { data } = $props();
	const t = useT('AskMasailPage');
</script>

<div class="max-w-3xl mx-auto px-4 sm:px-6 py-10">
	<h1 class="text-3xl font-bold text-foreground mb-6">{data.heading}</h1>
	{#if data.body}
		<div class="prose-content text-[15px] leading-relaxed text-foreground mb-8">{@html data.body}</div>
	{/if}
	{#if data.askQuestion}
		<AskForm />
	{:else}
		<div class="rounded-2xl border border-border bg-card p-6 text-center space-y-2" role="status">
			<h2 class="text-xl font-bold text-foreground">{t('closedTitle')}</h2>
			<p class="text-base text-muted-foreground">{t('closedBody')}</p>
		</div>
	{/if}
</div>
