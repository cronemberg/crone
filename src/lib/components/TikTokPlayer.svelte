<script lang="ts">
	import { tick } from 'svelte';

	export let videoId = '';
	export let username = '';
	export let title = 'TikTok video';
	export let thumbnailUrl = '';

	const TIKTOK_ORIGIN = ['https://www', 'tiktok', 'com'].join('.');

	let isEmbedded = false;
	let fetchedThumb = '';
	let lastFetchedUrl = '';
	let thumbFailed = false;

	$: safeVideoId = /^\d+$/.test(videoId) ? videoId : '';
	$: safeUsername = username.replace(/^@/, '').replace(/[^a-zA-Z0-9._]/g, '');
	$: videoUrl = safeVideoId
		? `${TIKTOK_ORIGIN}/${safeUsername ? `@${safeUsername}/` : ''}video/${safeVideoId}`
		: '';
	$: activeThumb = !thumbFailed ? thumbnailUrl || fetchedThumb : '';

	$: if (typeof window !== 'undefined' && !thumbnailUrl && videoUrl && videoUrl !== lastFetchedUrl) {
		lastFetchedUrl = videoUrl;
		thumbFailed = false;
		fetchThumbnail(videoUrl);
	}

	async function fetchThumbnail(targetUrl: string) {
		try {
			const res = await fetch(`/api/tiktok-oembed?url=${encodeURIComponent(targetUrl)}`);
			if (!res.ok) return;

			const data = await res.json();
			if (data?.thumbnail_url && targetUrl === lastFetchedUrl) {
				fetchedThumb = data.thumbnail_url;
			}
		} catch {
			// Mantém o fundo escuro caso falhe
		}
	}

	async function loadTikTokEmbed() {
		if (isEmbedded || !safeVideoId) return;

		isEmbedded = true;
		await tick();

		const existingScript = document.getElementById('tiktok-embed-script');
		if (existingScript) existingScript.remove();

		const script = document.createElement('script');
		script.id = 'tiktok-embed-script';
		script.src = `${TIKTOK_ORIGIN}/embed.js`;
		script.async = true;
		document.body.appendChild(script);
	}
</script>

{#if safeVideoId}
	<div class="tiktok-player">
		{#if isEmbedded}
			<blockquote
				class="tiktok-embed"
				cite={videoUrl}
				data-video-id={safeVideoId}
				style="width: 100%; max-width: 100%; min-width: 0; height: 100%; margin: 0; padding: 0;"
			>
				<section class="loading">
					<a href={videoUrl} target="_blank" rel="noopener noreferrer">{title}</a>
				</section>
			</blockquote>
		{:else}
			<button
				class="tiktok-preview"
				type="button"
				aria-label={`Play ${title}${safeUsername ? ` by @${safeUsername}` : ''}`}
				on:click={loadTikTokEmbed}
			>
				{#if activeThumb}
					<img
						src={activeThumb}
						alt=""
						data-no-image-zoom
						on:error={() => {
							thumbFailed = true;
						}}
					/>
				{:else}
					<span class="tiktok-brand" aria-hidden="true">TikTok</span>
				{/if}
				<span class="play-button" aria-hidden="true">
					<svg viewBox="0 0 24 24" fill="currentColor">
						<path d="M8 5.5v13l10-6.5z" />
					</svg>
				</span>
			</button>
		{/if}
	</div>
{:else}
	<p class="invalid-video">TikTok video ID is missing or invalid.</p>
{/if}

<style>
	.tiktok-player,
	.tiktok-preview {
		display: block;
		width: 100%;
		height: 100%;
	}

	.tiktok-player {
		overflow: hidden;
		width: 100%;
		background: #111827;
	}

	:global(.tiktok-embed) {
		width: 100% !important;
		min-width: 0 !important;
		max-width: 100% !important;
		height: 100% !important;
		margin: 0 !important;
		padding: 0 !important;
		background: transparent !important;
	}

	:global(.tiktok-embed iframe) {
		display: block;
		width: 100% !important;
		height: 100% !important;
		margin: 0;
		border: 0;
	}

	.loading {
		display: grid;
		height: 100%;
		place-items: center;
		padding: 1rem;
		text-align: center;
	}

	.loading a {
		color: white;
	}

	.tiktok-preview {
		position: relative;
		overflow: hidden;
		height: 100%;
		border: 0;
		padding: 0;
		background: radial-gradient(circle at 70% 30%, rgb(28 39 71 / 85%), transparent 48%),
			linear-gradient(145deg, #121827, #080a10);
		color: white;
		cursor: pointer;
	}

	.tiktok-preview img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.25s ease;
	}

	.tiktok-preview:hover img {
		transform: scale(1.03);
	}

	.tiktok-brand {
		position: absolute;
		top: 1.25rem;
		left: 1.25rem;
		font-size: 1.3rem;
		font-weight: 700;
	}

	.play-button {
		position: absolute;
		top: 50%;
		left: 50%;
		display: grid;
		width: 3.5rem;
		height: 3.5rem;
		place-items: center;
		transform: translate(-50%, -50%);
		border: 1px solid rgb(255 255 255 / 75%);
		border-radius: 9999px;
		background: rgb(15 23 42 / 78%);
		backdrop-filter: blur(4px);
		transition: transform 0.2s ease, background-color 0.2s ease;
	}

	.tiktok-preview:hover .play-button {
		transform: translate(-50%, -50%) scale(1.08);
		background: rgb(15 23 42 / 92%);
	}

	.play-button svg {
		width: 1.65rem;
		height: 1.65rem;
		margin-left: 0.15rem;
	}

	.invalid-video {
		margin: 0;
		color: #b91c1c;
	}
</style>
