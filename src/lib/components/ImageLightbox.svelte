<script lang="ts">
	let activeImg: HTMLImageElement | null = null;
	let startScrollY = 0;

	function closePeek() {
		if (!activeImg) return;
		activeImg.classList.remove('global-peek-active');
		activeImg = null;
	}

	function handleImageClick(event: MouseEvent) {
		const target = event.target;

		if (activeImg && target === activeImg) {
			event.preventDefault();
			event.stopPropagation();
			closePeek();
			return;
		}

		if (!(target instanceof HTMLImageElement)) {
			if (activeImg) closePeek();
			return;
		}

		// Ignora imagens que já usam o Peek próprio (FloatingPortfolio e ImageBlock) e thumbnails de cards
		if (
			target.closest(
				'a, [data-no-image-zoom], .peek-image-container, .slice-peek-container, .project-card'
			)
		) {
			if (activeImg) closePeek();
			return;
		}

		if (!target.closest('.project-slices')) {
			if (activeImg) closePeek();
			return;
		}

		event.preventDefault();
		event.stopPropagation();

		if (activeImg && activeImg !== target) {
			closePeek();
		}

		const rect = target.getBoundingClientRect();
		const contentWindow = target.closest<HTMLElement>('.content-window');
		const windowRect = contentWindow?.getBoundingClientRect();

		// Limites horizontais seguros (descontando a barra de rolagem do card à direita)
		const minLeft = Math.max(12, (windowRect?.left ?? 0) + 12);
		const maxRight = Math.min(
			window.innerWidth - 12,
			(windowRect?.right ?? window.innerWidth) - 22
		);

		const desiredScale = 2;
		const maxAvailableWidth = Math.max(rect.width, maxRight - minLeft);
		const safeScale = Math.min(desiredScale, maxAvailableWidth / rect.width);
		const deltaWidth = rect.width * (safeScale - 1);

		const slackRight = Math.max(0, maxRight - rect.right);
		const slackLeft = Math.max(0, rect.left - minLeft);

		let originX = 50;
		if (deltaWidth > 0) {
			const centeredLeft = deltaWidth / 2;
			if (centeredLeft <= slackLeft && centeredLeft <= slackRight) {
				originX = 50;
			} else {
				const rightGrowth = Math.min(deltaWidth, slackRight);
				const leftGrowth = Math.min(slackLeft, deltaWidth - rightGrowth);
				originX = Math.round((leftGrowth / deltaWidth) * 100);
			}
		}

		const overflowBottom = rect.top + rect.height * safeScale - (window.innerHeight - 16);
		const originY = overflowBottom > 0 ? 100 : 0;

		target.style.setProperty('--peek-origin', `${originX}% ${originY}%`);
		target.style.setProperty('--peek-scale', safeScale.toFixed(3));
		target.classList.add('global-peek-active');
		activeImg = target;
		startScrollY = window.scrollY;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && activeImg) {
			closePeek();
		}
	}

	function handleScroll() {
		if (activeImg && Math.abs(window.scrollY - startScrollY) > 120) {
			closePeek();
		}
	}
</script>

<svelte:window
	on:click={handleImageClick}
	on:keydown={handleKeydown}
	on:scroll|passive={handleScroll}
/>

<style>
	:global(.project-slices img:not(a img):not(.slice-peek-container img)) {
		position: relative;
		z-index: 1;
		cursor: zoom-in;
		transform: scale(1);
		transform-origin: var(--peek-origin, center top);
		box-shadow: 0 0 0 rgba(2, 6, 23, 0);
		transition:
			transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 320ms cubic-bezier(0.22, 1, 0.36, 1),
			z-index 0s linear 320ms;
		will-change: transform;
	}

	:global(.project-slices a img) {
		cursor: pointer;
	}

	:global(img.global-peek-active) {
		z-index: 40;
		cursor: zoom-out !important;
		box-shadow:
			0 1.4rem 3.2rem rgba(2, 6, 23, 0.28),
			0 0.35rem 1rem rgba(2, 6, 23, 0.14);
		transition:
			transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 320ms cubic-bezier(0.22, 1, 0.36, 1),
			z-index 0s linear 0s;
	}

	@media (min-width: 768px) {
		:global(img.global-peek-active) {
			transform: scale(var(--peek-scale, 2));
		}
	}

	@media (max-width: 767px) {
		:global(img.global-peek-active) {
			width: calc(100% + 2rem) !important;
			max-width: none !important;
			margin-inline: -1rem !important;
			border-radius: 0 !important;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.project-slices img) {
			transition: none;
		}
	}
</style>
