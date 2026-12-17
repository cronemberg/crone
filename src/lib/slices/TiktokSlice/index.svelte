<script lang="ts">
	import type { Content } from '@prismicio/client';
	import { PrismicRichText } from '@prismicio/svelte';
	import TikTokPlayer from '$lib/components/TikTokPlayer.svelte';

	export let slice: Content.TiktokSliceSlice;

	const videoId = slice.primary.tiktok_video_id || '';
	const username = slice.primary.tiktok_username || '@osunga';
</script>

<section class="tiktok-section py-8 px-4">
	<div class="tiktok-content max-w-6xl mx-auto">
		<div class="video-column">
			<div
				class="video-card shadow-2xl rounded-2xl overflow-hidden border border-blue-950 bg-blue-950"
			>
				<TikTokPlayer
					{videoId}
					{username}
					title={slice.primary.title_tiktok || 'TikTok video'}
					thumbnailUrl={slice.primary.thumbnail_override_tiktok?.url || ''}
				/>

				{#if slice.primary.caption_tiktok}
					<div class="caption-container bg-blue-950 p-5 text-white border-t border-white/5">
						<div class="caption-text text-sm italic leading-relaxed">
							<PrismicRichText field={slice.primary.caption_tiktok} />
						</div>
					</div>
				{/if}
			</div>
		</div>

		<div class="text-content text-left">
			{#if slice.primary.richtext_for_tiktok}
				<div class="prose prose-invert lg:prose-lg max-w-none">
					<PrismicRichText field={slice.primary.richtext_for_tiktok} />
				</div>
			{/if}
		</div>
	</div>
</section>

<style>
	.tiktok-content {
		display: flow-root;
	}

	.video-column {
		float: right;
		width: min(100%, 325px);
		margin: 0 0 1.5rem 1.5rem;
	}

	.video-card {
		width: min(100%, 325px);
	}

	.caption-text :global(p) {
		margin: 0;
	}

	@media (max-width: 767px) {
		.tiktok-content {
			display: flex;
			flex-direction: column;
		}

		.video-column {
			float: none;
			align-self: center;
			margin: 0 0 1.5rem;
		}
	}
</style>
