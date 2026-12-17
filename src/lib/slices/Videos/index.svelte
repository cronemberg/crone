<script lang="ts">
	import type { Content } from '@prismicio/client';
	import { PrismicRichText } from '@prismicio/svelte';
	import { asText } from '@prismicio/client';

	export let slice: Content.VideosSlice;

	// Pega o valor bruto que você colou no Prismic (pode ser só o ID ou o link completo)
	$: rawInput = (slice.primary.youtube_video_id || '').trim();

	// 1. Detecta automaticamente se o link contém /shorts/
	$: isShort = rawInput.includes('/shorts/');

	// 2. Extrai apenas o ID limpo, seja de link normal, link /shorts/ ou ID direto
	function extractYouTubeId(input: string): string {
		if (!input) return '';
		const match = input.match(
			/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
		);
		return match ? match[1] : input;
	}

		$: videoId = extractYouTubeId(rawInput);
	$: embedUrl = `https://youtube.com{videoId}`;
	$: watchUrl = isShort
		? `https://youtube.com{videoId}`
		: `https://youtube.com{videoId}`;
	$: captionText = slice.primary.caption ? asText(slice.primary.caption) : 'YouTube Video';
</script>

<section
	class="youtube-video-slice"
	class:is-vertical={isShort}
	data-slice-type={slice.slice_type}
	data-slice-variation={slice.variation}
>
	<div class="video-container">
		<div class="video-wrapper">
			{#if slice.primary.thumbnail_override?.url}
				<a href={watchUrl} target="_blank" rel="noopener noreferrer">
					<img src={slice.primary.thumbnail_override.url} alt={captionText} />
				</a>
			{:else}
				<div class="responsive-iframe">
					<iframe
						src={embedUrl}
						title={captionText}
						frameborder="0"
						allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
						allowfullscreen
					></iframe>
				</div>
			{/if}
		</div>

		{#if slice.primary.caption}
			<div class="caption">
				<PrismicRichText field={slice.primary.caption} />
			</div>
		{/if}
	</div>
</section>

<style>
	.youtube-video-slice {
		text-align: center;
		margin: 2rem 0;
		padding: 0 1rem;
	}

	.video-container {
		display: inline-block;
		text-align: left;
		width: 100%;
		max-width: 700px;
		margin: 0 auto;
	}

	/* Quando o link tiver /shorts/, reduz a largura e muda para vertical */
	.youtube-video-slice.is-vertical .video-container {
		max-width: 360px;
	}

	.video-wrapper iframe,
	.video-wrapper img {
		border-radius: 10px;
		display: block;
		width: 100%;
	}

	.responsive-iframe iframe {
		aspect-ratio: 16 / 9;
		width: 100%;
		height: auto;
	}

	.youtube-video-slice.is-vertical .responsive-iframe iframe {
		aspect-ratio: 9 / 16;
	}

	.caption {
		margin-top: 0.5rem;
		font-style: italic;
		color: #555;
	}

	.caption :global(p) {
		margin: 0;
	}
</style>
