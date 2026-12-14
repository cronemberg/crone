<script>
    import { SliceZone } from '@prismicio/svelte';
    import { components } from '$lib/slices';

    export let data;

    $: lang = data.lang || 'en-us';
</script>

<SliceZone slices={data.slices} {components} context={{ lang }} />
