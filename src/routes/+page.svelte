<script lang="ts">
	import type { PageData } from './$types';
	import PortfolioGateway from '$lib/components/PortfolioGateway.svelte';

	export let data: PageData;
</script>

<svelte:head>
	<title>{data.title}</title>
	<meta name="theme-color" content="#0b0d13" />
</svelte:head>

<PortfolioGateway lang={data.lang} />
