<script lang="ts">
	import { SliceZone } from '@prismicio/svelte';
	import { components } from '$lib/slices';
	import type { PortfolioSlice } from '$lib/portfolio-content';

	export let slices: PortfolioSlice[];
	export let lang = 'en-us';
</script>

<SliceZone {slices} {components} context={{ lang }} />
