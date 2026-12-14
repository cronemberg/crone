<script lang="ts">
	import type { Content } from '@prismicio/client';
	import ImageBlock from '$lib/slices/ImageBlock/index.svelte';
	import RichText from '$lib/slices/RichText/index.svelte';
	import TiktokSlice from '$lib/slices/TiktokSlice/index.svelte';
	import Videos from '$lib/slices/Videos/index.svelte';

	export let slices: Content.LportfolioDocument['data']['slices'];
</script>

{#each slices as slice}
	{#if slice.slice_type === 'image_block'}
		<ImageBlock {slice} />
	{:else if slice.slice_type === 'rich_text'}
		<RichText {slice} />
	{:else if slice.slice_type === 'tiktok_slice'}
		<TiktokSlice {slice} />
	{:else if slice.slice_type === 'videos'}
		<Videos {slice} />
	{/if}
{/each}
