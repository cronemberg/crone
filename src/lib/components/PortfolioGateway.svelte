<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
	import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
	import {
		GATEWAY_CROWN,
		GATEWAY_DESTINATIONS,
		GATEWAY_SCENE_PRESET,
		type GatewayChoice,
		type GatewayDestinationConfig,
		type RotationDegrees
	} from '$lib/portfolio-3d-config';

	type RotationChoice = GatewayChoice;

	const rotationStorageKey = 'portfolio-gateway-starting-rotations-v1';
	const cameraPreset = GATEWAY_SCENE_PRESET.camera;
	const interactionPreset = GATEWAY_SCENE_PRESET.interaction;
	const motionPreset = GATEWAY_SCENE_PRESET.motion;
	const videoDestination = getDestination('video-producer');
	const customerDestination = getDestination('customer-success');
	const defaultRotations: Record<RotationChoice, RotationDegrees> = {
		'video-producer': videoDestination.startingRotation,
		'customer-success': customerDestination.startingRotation,
		crown: GATEWAY_CROWN.startingRotation
	};

	export let lang = 'en-us';

	let canvas: HTMLCanvasElement;
	let loading = true;
	let loadError = false;
	let isPortuguese = false;
	let hoveredChoice: RotationChoice | null = null;
	let initialRotations: Record<RotationChoice, RotationDegrees> = defaultRotations;

	$: isPortuguese = lang === 'pt-br';

	function getDestination(choice: GatewayDestinationConfig['choice']) {
		const destination = GATEWAY_DESTINATIONS.find((item) => item.choice === choice);
		if (!destination) throw new Error(`Missing gateway configuration for "${choice}".`);
		return destination;
	}

	function readSavedRotations(): Record<RotationChoice, RotationDegrees> {
		const fallback = defaultRotations;

		try {
			const serialized = window.localStorage.getItem(rotationStorageKey);
			if (!serialized) return fallback;
			const parsed: unknown = JSON.parse(serialized);
			if (typeof parsed !== 'object' || parsed === null) {
				throw new TypeError('Os ângulos salvos devem ser um objeto.');
			}

			const toDegrees = (value: unknown, fallbackValue: number) =>
				typeof value === 'number' && Number.isFinite(value)
					? THREE.MathUtils.clamp(Math.round(value), 0, 360)
					: fallbackValue;
			const saved = parsed as Record<string, unknown>;

			return {
				'video-producer': {
					x: toDegrees(
						(saved['video-producer'] as Record<string, unknown> | undefined)?.x,
						defaultRotations['video-producer'].x
					),
					y: toDegrees(
						(saved['video-producer'] as Record<string, unknown> | undefined)?.y,
						defaultRotations['video-producer'].y
					),
					z: toDegrees(
						(saved['video-producer'] as Record<string, unknown> | undefined)?.z,
						defaultRotations['video-producer'].z
					)
				},
				'customer-success': {
					x: toDegrees(
						(saved['customer-success'] as Record<string, unknown> | undefined)?.x,
						defaultRotations['customer-success'].x
					),
					y: toDegrees(
						(saved['customer-success'] as Record<string, unknown> | undefined)?.y,
						defaultRotations['customer-success'].y
					),
					z: toDegrees(
						(saved['customer-success'] as Record<string, unknown> | undefined)?.z,
						defaultRotations['customer-success'].z
					)
				},
				crown: {
					x: toDegrees(
						(saved.crown as Record<string, unknown> | undefined)?.x,
						defaultRotations.crown.x
					),
					y: toDegrees(
						(saved.crown as Record<string, unknown> | undefined)?.y,
						defaultRotations.crown.y
					),
					z: toDegrees(
						(saved.crown as Record<string, unknown> | undefined)?.z,
						defaultRotations.crown.z
					)
				}
			};
		} catch (error) {
			console.error('Não foi possível carregar os ângulos iniciais salvos.', error);
			return fallback;
		}
	}

	onMount(() => {
		let renderer: THREE.WebGLRenderer | undefined;
		let frame = 0;
		let resizeObserver: ResizeObserver | undefined;
		let disposed = false;
		let hoveredModel: THREE.Group | undefined;
		let draggingModel: THREE.Group | undefined;
		let pressedModel: THREE.Group | undefined;
		let draggingPointerId: number | undefined;
		let lastPointerX = 0;
		let lastPointerY = 0;
		let pointerStartX = 0;
		let pointerStartY = 0;
		let draggingPointerType: string | undefined;
		let dragDistance = 0;
		let suppressClick = false;
		let clickSuppressionTimer: number | undefined;
		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(cameraPreset.fieldOfView, 1, 0.1, 100);
		const models: THREE.Group[] = [];
		const decorativeModels: THREE.Group[] = [];
		const animatedModels: THREE.Group[] = [];
		const raycaster = new THREE.Raycaster();
		const pointer = new THREE.Vector2();
		const clock = new THREE.Clock();
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
		initialRotations = readSavedRotations();

		camera.position.set(cameraPreset.position.x, cameraPreset.position.y, cameraPreset.position.z);
		scene.add(new THREE.HemisphereLight('#fff0d4', '#292b43', 2.2));

		const keyLight = new THREE.DirectionalLight('#fff1d2', 3.2);
		keyLight.position.set(-4, 6, 6);
		scene.add(keyLight);

		const rimLight = new THREE.PointLight('#8daaff', 18, 18);
		rimLight.position.set(4, 1, 3);
		scene.add(rimLight);

		try {
			renderer = new THREE.WebGLRenderer({
				canvas,
				alpha: true,
				antialias: true,
				powerPreference: 'low-power'
			});
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
			renderer.outputColorSpace = THREE.SRGBColorSpace;
		} catch (error) {
			console.error('Não foi possível iniciar a cena 3D de entrada.', error);
			loadError = true;
			loading = false;
		}

		function resize() {
			if (!renderer) return;
			const { width, height } = canvas.getBoundingClientRect();
			if (width === 0 || height === 0) return;
			camera.aspect = width / height;
			camera.position.x = 0;
			camera.updateProjectionMatrix();
			renderer.setSize(width, height, false);
			const isMobile = camera.aspect < cameraPreset.mobileAspect;
			if (isMobile) {
				models.forEach((model) => {
					const layout = model.userData.layout as GatewayDestinationConfig['layout'];
					model.position.set(model.userData.side * layout.mobileSide, model.userData.baseY, 0);
					model.userData.baseScale = layout.mobileScale;
					model.scale.setScalar(model.userData.baseScale);
				});
			} else {
				models.forEach((model) => {
					const layout = model.userData.layout as GatewayDestinationConfig['layout'];
					model.position.set(model.userData.side * layout.desktopSide, model.userData.baseY, 0);
					model.userData.baseScale = layout.desktopScale;
					model.scale.setScalar(model.userData.baseScale);
				});
			}

			decorativeModels.forEach((model) => {
				const layout = isMobile ? GATEWAY_CROWN.layout.mobile : GATEWAY_CROWN.layout.desktop;
				model.position.set(layout.x, layout.y, layout.z);
				model.userData.baseY = layout.y;
				model.userData.baseScale = layout.scale;
				model.scale.setScalar(model.userData.baseScale);
			});
			renderer.render(scene, camera);
		}

		function modelAtPointer(event: PointerEvent) {
			const bounds = canvas.getBoundingClientRect();
			pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
			pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);
			const hit = raycaster.intersectObjects(
				[...models.filter(Boolean), ...decorativeModels],
				true
			)[0]?.object;
			let parent: THREE.Object3D | null = hit || null;
			while (parent && !(parent instanceof THREE.Group && parent.userData.choice)) {
				parent = parent.parent;
			}
			return parent instanceof THREE.Group ? parent : undefined;
		}

		function updateHoveredModel(nextHovered: THREE.Group | undefined) {
			if (hoveredModel !== nextHovered) {
				hoveredModel = nextHovered;
				hoveredChoice = hoveredModel?.userData.choice || null;
				canvas.style.cursor = hoveredModel
					? hoveredModel.userData.href
						? 'pointer'
						: 'grab'
					: 'default';
			}
		}

		function updatePointer(event: PointerEvent) {
			if (draggingModel) {
				updateHoveredModel(draggingModel);
				return;
			}
			updateHoveredModel(modelAtPointer(event));
		}

		function handleClick() {
			if (suppressClick) {
				suppressClick = false;
				pressedModel = undefined;
				if (clickSuppressionTimer !== undefined) {
					window.clearTimeout(clickSuppressionTimer);
					clickSuppressionTimer = undefined;
				}
				return;
			}
			const clickedModel = pressedModel || hoveredModel;
			pressedModel = undefined;
			if (!clickedModel?.userData.href) return;
			void goto(clickedModel.userData.href);
		}

		function animate() {
			if (!renderer || disposed) return;
			const delta = Math.min(clock.getDelta(), 0.05);
			const time = clock.elapsedTime;
			animatedModels.forEach((model, index) => {
				const isHovered = model === hoveredModel;
				const isCrown = model.userData.choice === 'crown';
				const idleBob = reducedMotion.matches
					? 0
					: Math.sin(
							time * motionPreset.destinationBobSpeed + index * motionPreset.destinationBobPhase
						) * motionPreset.destinationBobAmplitude;
				const verticalMotionScale = isCrown ? motionPreset.crownBobScale : 1;
				const targetY =
					model.userData.baseY +
					(isHovered ? motionPreset.hoverLift : idleBob) * verticalMotionScale;
				const targetScale = model.userData.baseScale * (isHovered ? motionPreset.hoverScale : 1);
				model.position.y = THREE.MathUtils.damp(model.position.y, targetY, 8, delta);
				model.scale.setScalar(THREE.MathUtils.damp(model.scale.x, targetScale, 12, delta));

				if (isCrown && !isHovered && !reducedMotion.matches) {
					model.rotation.y =
						Number(model.userData.baseRotationY || 0) +
						Math.sin(time * motionPreset.crownRotationSpeed) *
							THREE.MathUtils.degToRad(motionPreset.crownRotationAmplitudeDegrees);
				} else if (!isHovered && !reducedMotion.matches) {
					model.rotation.y += motionPreset.destinationRotationY * (index === 0 ? 1 : -1);
					model.rotation.z = Math.sin(time * 0.6 + index) * motionPreset.destinationRotationZ;
				}
			});
			renderer.render(scene, camera);
			frame = requestAnimationFrame(animate);
		}

		function handlePointerLeave() {
			if (!draggingModel) updateHoveredModel(undefined);
		}

		function handlePointerDown(event: PointerEvent) {
			if (draggingModel) return;
			pressedModel = undefined;
			updatePointer(event);
			if (!hoveredModel) return;
			draggingModel = hoveredModel;
			draggingPointerId = event.pointerId;
			draggingPointerType = event.pointerType;
			lastPointerX = event.clientX;
			lastPointerY = event.clientY;
			pointerStartX = event.clientX;
			pointerStartY = event.clientY;
			dragDistance = 0;
			pressedModel = hoveredModel;
			canvas.setPointerCapture(event.pointerId);
		}

		function handleDrag(event: PointerEvent) {
			if (!draggingModel || event.pointerId !== draggingPointerId) return;
			const deltaX = event.clientX - lastPointerX;
			const deltaY = event.clientY - lastPointerY;
			dragDistance = Math.max(
				dragDistance,
				Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY)
			);
			const dragThreshold =
				draggingPointerType === 'touch'
					? interactionPreset.touchDragThreshold
					: interactionPreset.mouseDragThreshold;
			if (dragDistance > dragThreshold) {
				draggingModel.rotation.y += deltaX * motionPreset.dragRotationY;
				draggingModel.rotation.x = THREE.MathUtils.clamp(
					draggingModel.rotation.x + deltaY * motionPreset.dragRotationX,
					-0.65,
					0.65
				);
				if (draggingModel.userData.choice === 'crown') {
					draggingModel.userData.baseRotationY = draggingModel.rotation.y;
				}
			}
			lastPointerX = event.clientX;
			lastPointerY = event.clientY;
		}

		function finishDrag(event: PointerEvent) {
			if (!draggingModel || event.pointerId !== draggingPointerId) return;
			if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
			const dragThreshold =
				draggingPointerType === 'touch'
					? interactionPreset.touchDragThreshold
					: interactionPreset.mouseDragThreshold;
			if (dragDistance > dragThreshold) {
				suppressClick = true;
				clickSuppressionTimer = window.setTimeout(() => {
					suppressClick = false;
					clickSuppressionTimer = undefined;
				}, 250);
			} else if (event.type === 'pointercancel') {
				pressedModel = undefined;
			}
			draggingModel = undefined;
			draggingPointerId = undefined;
			draggingPointerType = undefined;
		}

		canvas.addEventListener('pointermove', updatePointer);
		canvas.addEventListener('pointermove', handleDrag);
		canvas.addEventListener('pointerdown', handlePointerDown);
		canvas.addEventListener('pointerup', finishDrag);
		canvas.addEventListener('pointercancel', finishDrag);
		canvas.addEventListener('pointerleave', handlePointerLeave);
		canvas.addEventListener('click', handleClick);

		if (renderer) {
			const loader = new GLTFLoader();
			const dracoLoader = new DRACOLoader();
			dracoLoader.setDecoderPath('https://www.gstatic.com' + '/draco/versioned/decoders/1.5.7/');
			loader.setDRACOLoader(dracoLoader);
			loader.setMeshoptDecoder(MeshoptDecoder);
			const destinations = GATEWAY_DESTINATIONS;
			const crownPromise = loader.loadAsync(GATEWAY_CROWN.model).then((gltf) => {
				const model = gltf.scene;
				const bounds = new THREE.Box3().setFromObject(model);
				const size = bounds.getSize(new THREE.Vector3());
				const largestSide = Math.max(size.x, size.y, size.z);
				if (!Number.isFinite(largestSide) || largestSide <= 0) {
					throw new Error('O modelo decorativo Crown.glb não possui dimensões válidas.');
				}
				model.scale.setScalar(GATEWAY_CROWN.normalizedSize / largestSide);
				model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()));
				const group = new THREE.Group();
				group.userData.baseY = GATEWAY_CROWN.layout.desktop.y;
				group.userData.baseScale = GATEWAY_CROWN.layout.desktop.scale;
				group.userData.choice = GATEWAY_CROWN.choice;
				group.userData.baseRotationY = THREE.MathUtils.degToRad(initialRotations.crown.y);
				group.position.set(
					GATEWAY_CROWN.layout.desktop.x,
					group.userData.baseY,
					GATEWAY_CROWN.layout.desktop.z
				);
				group.scale.setScalar(group.userData.baseScale);
				const savedRotation = initialRotations.crown;
				group.rotation.set(
					THREE.MathUtils.degToRad(savedRotation.x),
					THREE.MathUtils.degToRad(savedRotation.y),
					THREE.MathUtils.degToRad(savedRotation.z)
				);
				group.add(model);
				decorativeModels.push(group);
				animatedModels.push(group);
				scene.add(group);
			});

			Promise.all([
				crownPromise,
				...destinations.map(async (destination, index) => {
					const gltf = await loader.loadAsync(destination.model);
					const model = gltf.scene;
					const originalBounds = new THREE.Box3().setFromObject(model);
					const originalSize = originalBounds.getSize(new THREE.Vector3());
					const largestSide = Math.max(originalSize.x, originalSize.y, originalSize.z);
					if (!Number.isFinite(largestSide) || largestSide <= 0) {
						throw new Error(`O modelo 3D não possui dimensões válidas: ${destination.model}`);
					}

					model.scale.setScalar(destination.targetSize / largestSide);
					const bounds = new THREE.Box3().setFromObject(model);
					model.position.sub(bounds.getCenter(new THREE.Vector3()));
					model.traverse((object) => {
						if (object instanceof THREE.Mesh) {
							object.castShadow = false;
							object.receiveShadow = false;
						}
					});

					const group = new THREE.Group();
					group.userData.href = destination.href;
					group.userData.choice = destination.choice;
					group.userData.side = index === 0 ? -1 : 1;
					group.userData.baseY = destination.layout.baseY;
					group.userData.layout = destination.layout;
					const savedRotation = initialRotations[destination.choice];
					group.rotation.set(
						THREE.MathUtils.degToRad(savedRotation.x),
						THREE.MathUtils.degToRad(savedRotation.y),
						THREE.MathUtils.degToRad(savedRotation.z)
					);
					group.add(model);
					models[GATEWAY_DESTINATIONS.indexOf(destination)] = group;
					animatedModels.push(group);
					scene.add(group);
				})
			])
				.then(() => {
					if (disposed) return;
					loading = false;
					resize();
					animate();
				})
				.catch((error: unknown) => {
					if (disposed) return;
					console.error('Não foi possível carregar os modelos da entrada 3D.', error);
					loadError = true;
					loading = false;
				});

			resizeObserver = new ResizeObserver(resize);
			resizeObserver.observe(canvas);
		}

		return () => {
			disposed = true;
			cancelAnimationFrame(frame);
			resizeObserver?.disconnect();
			canvas.removeEventListener('pointermove', updatePointer);
			canvas.removeEventListener('pointermove', handleDrag);
			canvas.removeEventListener('pointerdown', handlePointerDown);
			canvas.removeEventListener('pointerup', finishDrag);
			canvas.removeEventListener('pointercancel', finishDrag);
			canvas.removeEventListener('pointerleave', handlePointerLeave);
			canvas.removeEventListener('click', handleClick);
			if (clickSuppressionTimer !== undefined) window.clearTimeout(clickSuppressionTimer);
			renderer?.dispose();
			scene.traverse((object) => {
				if (object instanceof THREE.Mesh) {
					object.geometry.dispose();
					const materials = Array.isArray(object.material) ? object.material : [object.material];
					materials.forEach((material) => material.dispose());
				}
			});
		};
	});
</script>

<section class="gateway" aria-label={isPortuguese ? 'Escolha um portfólio' : 'Choose a portfolio'}>
	<canvas bind:this={canvas} class="gateway-canvas" aria-hidden="true"></canvas>

	<header class="gateway-heading">
		<p class="eyebrow">CRONEMBERGER.WORK</p>
		<h1>João Lucas Cronemberger</h1>
	</header>

	{#if loading}
		<p class="scene-status" role="status">
			{isPortuguese ? 'Preparando os objetos 3D…' : 'Preparing the 3D objects…'}
		</p>
	{:else if loadError}
		<p class="scene-status error" role="alert">
			{isPortuguese
				? 'Não foi possível carregar a cena. Atualize a página para tentar novamente.'
				: 'The scene could not load. Refresh the page to try again.'}
		</p>
	{/if}

	{#if hoveredChoice && hoveredChoice !== 'crown'}
		<aside class="hover-details" aria-live="polite" aria-atomic="true">
			<p class="eyebrow">
				{hoveredChoice === 'video-producer' ? '01' : '02'} · {isPortuguese
					? 'PORTFÓLIO'
					: 'PORTFOLIO'}
			</p>
			<h2>
				{hoveredChoice === 'video-producer' ? 'Video Producer' : 'Customer Success'}
			</h2>
			<p>
				{#if hoveredChoice === 'video-producer'}
					{isPortuguese
						? 'Estrategista de Conteúdo para YouTube | Produtor de Vídeo'
						: 'YouTube Content Strategist | Video Producer'}
				{:else}
					{isPortuguese
						? 'Suporte ao Cliente e Enablement'
						: 'Customer Support & Enablement | Bilingual'}
				{/if}
			</p>
			<span>{isPortuguese ? 'Clique para entrar' : 'Click to enter'} ↗</span>
		</aside>
	{/if}

	<div class="mobile-choice-labels" aria-hidden="true">
		<div class="mobile-choice-label">
			<strong>Video Producer</strong>
			<span>
				{isPortuguese
					? 'Estrategista de Conteúdo para YouTube | Produtor de Vídeo'
					: 'YouTube Content Strategist | Video Producer'}
			</span>
		</div>
		<div class="mobile-choice-label">
			<strong>Customer Success</strong>
			<span>
				{isPortuguese
					? 'Suporte ao Cliente e Enablement'
					: 'Customer Support & Enablement | Bilingual'}
			</span>
		</div>
	</div>

	<nav
		class="screen-reader-only"
		aria-label={isPortuguese ? 'Áreas do portfólio' : 'Portfolio areas'}
	>
		<a href="/video-producer"
			>{isPortuguese ? 'Portfólio de Video Producer' : 'Video Producer portfolio'}</a
		>
		<a href="/customer-success"
			>{isPortuguese ? 'Portfólio de Customer Success' : 'Customer Success portfolio'}</a
		>
	</nav>

	<p class="hint">
		{isPortuguese
			? 'Toque para girar · toque em um objeto para entrar'
			: 'Tap to rotate · tap an object to enter'}
	</p>
</section>

<style>
	.gateway {
		position: relative;
		display: flex;
		min-height: 100svh;
		flex-direction: column;
		align-items: center;
		overflow: hidden;
		color: #f3efe8;
		isolation: isolate;
	}

	.gateway-canvas {
		position: absolute;
		inset: 0;
		z-index: 0;
		width: 100%;
		height: 100%;
		touch-action: pan-y;
	}

	.gateway-heading {
		position: relative;
		z-index: 1;
		width: min(100% - 2rem, 58rem);
		padding-top: clamp(6.5rem, 12vh, 8rem);
		text-align: center;
		pointer-events: none;
	}

	.eyebrow {
		color: #e8bd7a;
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0em;
		text-transform: uppercase;
	}

	h1 {
		margin: 1rem 0 0;
		font-size: clamp(1.8rem, 4.4vw, 3.2rem);
		font-weight: 500;
		letter-spacing: 0em;
		line-height: 0.98;
	}

	.hover-details {
		position: absolute;
		z-index: 2;
		bottom: clamp(5.2rem, 13vh, 8rem);
		left: 50%;
		width: min(90vw, 34rem);
		transform: translateX(-50%);
		text-align: center;
		pointer-events: none;
		animation: reveal-details 220ms ease-out both;
	}

	.hover-details .eyebrow {
		margin: 0 0 0.45rem;
	}

	.hover-details h2 {
		margin: 0;
		font-size: clamp(1.6rem, 3.2vw, 2.5rem);
		font-weight: 600;
		letter-spacing: 0em;
	}

	.hover-details > p:not(.eyebrow) {
		margin: 0.45rem 0 0.7rem;
		color: #c4c0bc;
		font-size: clamp(0.82rem, 1.4vw, 1rem);
	}

	.hover-details > span {
		color: #e8bd7a;
		font-size: 0.66rem;
		font-weight: 700;
		letter-spacing: 0em;
		text-transform: uppercase;
	}

	.mobile-choice-labels {
		display: none;
	}

	.screen-reader-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		clip-path: inset(50%);
	}

	.screen-reader-only:focus-within {
		position: fixed;
		z-index: 5;
		right: 1rem;
		bottom: 1rem;
		left: 1rem;
		display: flex;
		width: auto;
		height: auto;
		justify-content: center;
		gap: 1rem;
		padding: 1rem;
		border: 1px solid rgba(236, 226, 207, 0.25);
		border-radius: 0.6rem;
		background: #171922;
		clip: auto;
		clip-path: none;
		white-space: normal;
	}

	.screen-reader-only a {
		color: #f3efe8;
	}

	.screen-reader-only a:focus-visible {
		outline: 2px solid #e8bd7a;
		outline-offset: 3px;
	}

	.hint,
	.scene-status {
		position: absolute;
		z-index: 1;
		bottom: 1.35rem;
		margin: 0;
		color: #a9a7a5;
		font-size: 0.72rem;
		letter-spacing: 0em;
		text-align: center;
		pointer-events: none;
	}

	.scene-status {
		top: 56%;
		bottom: auto;
	}

	.scene-status.error {
		color: #f0a68d;
	}

	@media (max-width: 640px) {
		.gateway {
			min-height: 700px;
		}

		.gateway-heading {
			padding-top: 2rem;
		}

		.gateway-heading h1 {
			font-size: clamp(1.75rem, 7vw, 2.4rem);
		}

		.hover-details {
			display: none;
		}

		.mobile-choice-labels {
			position: absolute;
			z-index: 2;
			bottom: 9.5rem;
			left: 0;
			display: grid;
			width: 100%;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.5rem;
			padding: 0 0.75rem;
			pointer-events: none;
		}

		.mobile-choice-label {
			display: grid;
			align-content: start;
			gap: 0.25rem;
			text-align: center;
		}

		.mobile-choice-label strong {
			color: #e8bd7a;
			font-size: 0.9rem;
			line-height: 1.15;
		}

		.mobile-choice-label span {
			color: #c4c0bc;
			font-size: 0.65rem;
			line-height: 1.25;
		}

		.hint {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hover-details {
			animation: none;
		}
	}

	@keyframes reveal-details {
		from {
			opacity: 0;
			transform: translate(-50%, 0.5rem);
		}

		to {
			opacity: 1;
			transform: translate(-50%, 0);
		}
	}
</style>
