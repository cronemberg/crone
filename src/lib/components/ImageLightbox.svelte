<script lang="ts">
	let imageUrl = '';
	let imageAlt = '';

	function handleImageClick(event: MouseEvent) {
		const target = event.target;
		if (!(target instanceof HTMLImageElement)) return;
		if (!target.closest('.project-tab-image, .project-hub-image, .project-card, .project-slices')) return;
		if (target.closest('a, [data-no-image-zoom], [data-image-lightbox]')) return;

		event.preventDefault();
		event.stopPropagation();
		imageUrl = target.currentSrc || target.src;
		imageAlt = target.alt;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') close();
	}

	function close() {
		imageUrl = '';
		imageAlt = '';
	}
</script>

<svelte:window on:click|capture={handleImageClick} on:keydown={handleKeydown} />

{#if imageUrl}
	<div
		class="image-lightbox"
		data-image-lightbox
		role="dialog"
		aria-modal="true"
		aria-label="Image preview"
	>
		<button class="close-button" type="button" aria-label="Close image preview" on:click={close}>
			<span aria-hidden="true">&times;</span>
		</button>
		<img src={imageUrl} alt={imageAlt} />
	</div>
{/if}

<style>
	:global(.project-tab-image img, .project-hub-image img, .project-card img, .project-slices img) {
		cursor: zoom-in;
	}

	:global(.project-slices a img) {
		cursor: pointer;
	}

	.image-lightbox {
		position: fixed;
		z-index: 10000;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 3.5rem 1rem 1rem;
		background: rgb(3 7 18 / 92%);
	}

	.image-lightbox img {
		display: block;
		max-width: min(96vw, 90rem);
		max-height: calc(100vh - 5rem);
		object-fit: contain;
		border-radius: 0.5rem;
		box-shadow: 0 1.5rem 5rem rgb(0 0 0 / 45%);
		cursor: default;
	}

	.close-button {
		position: absolute;
		top: 1rem;
		right: 1rem;
		display: grid;
		width: 2.75rem;
		height: 2.75rem;
		place-items: center;
		border: 1px solid rgb(255 255 255 / 35%);
		border-radius: 9999px;
		background: rgb(15 23 42 / 80%);
		color: white;
		font-size: 1.75rem;
		line-height: 1;
		cursor: pointer;
	}

	.close-button:focus-visible {
		outline: 2px solid #fde047;
		outline-offset: 3px;
	}
</style>
