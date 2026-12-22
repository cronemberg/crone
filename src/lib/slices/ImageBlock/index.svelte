<script lang="ts">
	import type { Content } from '@prismicio/client';
	import { PrismicImage } from '@prismicio/svelte';

	export let slice: Content.ImageBlockSlice;
	
</script>

<PrismicImage field={slice.primary.image} class="not-prose w-full h-full rounded-md my-10 md:my-14 lg:my-16"/>
<style>
	.slice-peek-container {
		position: relative;
		z-index: 1;
		transition: z-index 0s linear 320ms;
	}

	.slice-peek-trigger {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: 0.375rem;
		background: transparent;
		cursor: zoom-in;
		transform: scale(1);
		transform-origin: center center;
		transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
		will-change: transform;
	}

	.slice-peek-trigger :global(img) {
		box-shadow: 0 0 0 rgba(2, 6, 23, 0);
		transition: box-shadow 320ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.slice-peek-container.is-peeking {
		z-index: 40;
		transition: z-index 0s linear 0s;
	}
	
	@media (min-width: 768px) {
		.slice-peek-container.is-peeking .slice-peek-trigger {
			transform: scale(1.35);
		}
	}
</style>