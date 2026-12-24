<script lang="ts">
	import { isFilled, type Content, type LinkField } from '@prismicio/client';
	import { PrismicRichText } from '@prismicio/svelte';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import * as THREE from 'three';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
	import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
	import Button from '$lib/components/Button.svelte';
	import IconDownload from '~icons/line-md/downloading-loop';
	import IconEmail from '~icons/line-md/email';
	import IconLinkedin from '~icons/fa-brands/linkedin';
	import IconYoutube from '~icons/line-md/youtube-filled';
	import PortfolioProjectSlices from '$lib/components/PortfolioProjectSlices.svelte';
	import TikTokPlayer from '$lib/components/TikTokPlayer.svelte';
	import type {
		PortfolioHubContent,
		PortfolioSlice,
		PortfolioTabSlices
	} from '$lib/portfolio-content';
	import {
		getPortfolioSceneItems,
		PORTFOLIO_3D_PRESETS,
		type PortfolioVariant,
		type RotationAxis,
		type RotationDegrees,
		type SceneItem
	} from '$lib/portfolio-3d-config';

	type ProjectTabEntry = Content.LportfolioDocument['data']['project_tabs'][number];
		type ProjectTabEntryWithMedia = ProjectTabEntry & {
		images?: ProjectTabEntry['content'];
		videos?: LinkField[];
		tiktoks?: LinkField[];
		media_order?: ProjectTabEntry['tab_label_en'];
		collapse_other_videos?: boolean;
	};
	type ProjectTabTiktokVideo = {
		videoId: string;
		username: string;
		title: string;
		richText: ProjectTabEntry['content'] | null;
		thumbnailUrl: string;
		caption: ProjectTabEntry['content'] | null;
		originalUrl?: string;
	};

	type ProjectTabMediaItem =
		| { key: string; kind: 'image'; url: string; alt: string }
		| { key: string; kind: 'video'; url: string; portrait: boolean }
		| { key: string; kind: 'tiktok'; video: ProjectTabTiktokVideo };
	type ProjectTabView = {
		id: string;
		labelEn: string;
		labelPt: string;
		content: ProjectTabEntry['content'] | null;
		mediaItems: ProjectTabMediaItem[];
		collapseOtherVideos: boolean;
		tiktokVideos: ProjectTabTiktokVideo[];
		slices: PortfolioSlice[];
		legacyContent: boolean;
	};

	type ProjectEntry = {
		id: string;
		uid: string;
		title: string;
		date: string | null;
		tags: string[];
		summary: string;
		description: string;
		image: string;
		tabs: Content.LportfolioDocument['data']['project_tabs'];
		tabSlices: PortfolioTabSlices;
	};
	export let variant: PortfolioVariant;
	export let lang = 'en-us';
	export let name = 'João Lucas Cronemberger';
	export let role = '';
	export let emailUrl = '';
	export let resumeLink: LinkField | null = null;
	export let resumeLabel = 'Download CV';
	export let projects: ProjectEntry[] = [];
	export let portfolioProjects: ProjectEntry[] = [];
	export let portfolioHub: PortfolioHubContent | null = null;
	export let settings: Content.SetttingsDocument;

	const { camera, layout, scale, motion, interaction } = PORTFOLIO_3D_PRESETS;
	const { distance: cameraDistance, fieldOfView: cameraFieldOfView } = camera;
	const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
	const rotationStorageKey = 'floating-portfolio-starting-rotations-v1';
	const defaultTabLabels = [
		{ en: 'Outcome', pt: 'Resultado' },
		{ en: 'Context', pt: 'Contexto' },
		{ en: 'Process', pt: 'Processo' }
	];

	let stage: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let mobileModelAnchor: HTMLElement | null = null;
	let isPortuguese = false;
	let loading = true;
	let loadError = false;
	let hoveredId: string | null = null;
	let hoverLabelPosition = { x: 16, y: 16 };
	let itemLabels: Record<string, string> = {};
	let activeItem: SceneItem | null = null;
	let activeProject: ProjectEntry | null = null;
	let hubProjects: ProjectEntry[] = [];
	let activeProjectTabIndex = 0;
	let activeVideoKey = '';
	let activePortraitKey = '';
	let peekImageKey: string | null = null;
	let peekStyles: Record<string, string> = {};
	let peekStartScrollY = 0;
	let initialRotations: Record<string, RotationDegrees> = {};
	let stageWidth = 0;
	let stageHeight = 0;
	let stageViewportTop = 0;
	let stageContentIsScrollable = false;
	let inlineSelectedModel = false;
	let inlineModelBackStyle = '';
	let desktopObjectTargets: { item: SceneItem; style: string }[] = [];
	let updateSceneLayout: (selectedItem: SceneItem | null, items: SceneItem[]) => void = () => {};
	let prevPeekImageKey: string | null = null;
	let closingPeekImageKey: string | null = null;
	let closingPeekTimer: ReturnType<typeof setTimeout> | undefined;

	$: if (peekImageKey !== prevPeekImageKey) {
		closingPeekImageKey = prevPeekImageKey;
		prevPeekImageKey = peekImageKey;
		clearTimeout(closingPeekTimer);
		if (closingPeekImageKey) {
			closingPeekTimer = setTimeout(() => {
				closingPeekImageKey = null;
			}, 320);
		}
	}


	$: isPortuguese = lang === 'pt-br';
	$: sceneItems = getPortfolioSceneItems(variant);
	$: itemLabels = {
		...sceneItems.reduce<Record<string, string>>((labels, item) => {
			const project =
				item.kind === 'project' || item.kind === 'sample' ? findProject(item, projects) : null;
			labels[item.id] =
				project?.title ||
				(item.id === 'contact' ? portfolioHub?.contactLabel : '') ||
				(isPortuguese ? item.titlePt : item.titleEn);
			return labels;
		}, {}),
		...(portfolioHub?.title ? { projects: portfolioHub.title } : {})
	};
	$: activeProjectTabs = activeProject ? getProjectTabs(activeProject) : [];
	$: hubProjects = getHubProjects(portfolioHub, projects, portfolioProjects);
	$: hasHubResumeSettings = Boolean(portfolioHub?.resumeButtonLabel || portfolioHub?.resumeFile);
	$: downloadResumeLink = hasHubResumeSettings ? portfolioHub?.resumeFile : resumeLink;
	$: downloadResumeLabel =
		portfolioHub?.resumeButtonLabel ||
		(hasHubResumeSettings ? (isPortuguese ? 'Baixar currículo' : 'Download CV') : resumeLabel);
	$: activeProjectTabLabels = activeProjectTabs.map((tab) =>
		isPortuguese ? tab.labelPt || tab.labelEn : tab.labelEn || tab.labelPt
	);
	$: activeProjectTab = activeProjectTabs[activeProjectTabIndex] ?? null;
	$: inlineSelectedModel =
		activeItem !== null &&
		((activeItem.kind === 'projects' && activeProject === null) || activeProjectTabs.length > 0);
	$: if (activeProject) {
		const localizedProject = projects.find((project) => project.uid === activeProject?.uid);
		if (localizedProject && localizedProject !== activeProject) activeProject = localizedProject;
	}
	$: if (activeItem?.kind === 'sample' && activeProject && !findProject(activeItem)) {
		const localizedTitle = isPortuguese ? activeItem.titlePt : activeItem.titleEn;
		if (activeProject.title !== localizedTitle) {
			activeProject = { ...activeProject, title: localizedTitle };
		}
	}
	$: activeItemId = activeItem?.id;
	$: otherItems = activeItemId ? sceneItems.filter((item) => item.id !== activeItemId) : [];
	$: linkedinUrl = isFilled.link(settings?.data.linkedin_link)
		? (settings.data.linkedin_link.url ?? '')
		: '';
	$: youtubeUrl = isFilled.link(settings?.data.youtube_link)
		? (settings.data.youtube_link.url ?? '')
		: '';
	$: contactEmail = getEmailAddress(emailUrl);
	$: updateSceneLayout(activeItem, sceneItems);

	function normalizeMediaKey(token: string) {
		return token.trim().toLowerCase().replace(/[\s_-]+/g, '');
	}

	function closePeekImage() {
		peekImageKey = null;
	}

	function togglePeekImage(key: string, event: MouseEvent) {
		if (peekImageKey === key) {
			closePeekImage();
			return;
		}

		const trigger = event.currentTarget as HTMLElement | null;
		if (trigger && typeof window !== 'undefined') {
			const rect = trigger.getBoundingClientRect();
			const contentWindow = trigger.closest<HTMLElement>('.content-window');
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

			let originX = 0;
			if (deltaWidth > 0) {
				// Usa o espaço livre da direita primeiro e joga o restante para a esquerda
				const rightGrowth = Math.min(deltaWidth, slackRight);
				const leftGrowth = Math.min(slackLeft, deltaWidth - rightGrowth);
				originX = Math.round((leftGrowth / deltaWidth) * 100);
			}

			const overflowBottom = rect.top + rect.height * safeScale - (window.innerHeight - 16);
			const originY = overflowBottom > 0 ? 100 : 0;

			peekStyles = {
				...peekStyles,
				[key]: `--peek-origin:${originX}% ${originY}%;--peek-scale:${safeScale.toFixed(3)}`
			};
			peekStartScrollY = window.scrollY;
		}

		peekImageKey = key;
	}

	function handlePeekKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && peekImageKey) {
			closePeekImage();
		}
	}

	function handlePeekScroll() {
		if (peekImageKey && Math.abs(window.scrollY - peekStartScrollY) > 120) {
			closePeekImage();
		}
	}

	function handlePeekOutsideClick(event: MouseEvent) {
		if (!peekImageKey) return;
		const target = event.target as HTMLElement | null;
		if (!target?.closest('.peek-image-container.is-peeking')) {
			closePeekImage();
		}
	}

		function isPortraitMediaItem(item: ProjectTabMediaItem) {
		return item.kind === 'tiktok' || (item.kind === 'video' && item.portrait);
	}

	function getTabMediaState(
		tab: ProjectTabView,
		currentVideoKey: string,
		currentPortraitKey: string
		
	) {
		
		const horizontalVideos = tab.mediaItems.filter(
			(item): item is Extract<ProjectTabMediaItem, { kind: 'video' }> =>
				item.kind === 'video' && !item.portrait
		);
		const portraitVideos = tab.mediaItems.filter(isPortraitMediaItem);
		const otherItems = tab.mediaItems.filter((item) => item.kind === 'image');

		const hasMultipleHorizontal = horizontalVideos.length > 1 && tab.collapseOtherVideos;
		const activeHorizontalKey = horizontalVideos.some((v) => v.key === currentVideoKey)
			? currentVideoKey
			: (horizontalVideos[0]?.key ?? '');

		const hasMultiplePortrait = portraitVideos.length > 1 && tab.collapseOtherVideos;
		const activeVerticalKey = portraitVideos.some((v) => v.key === currentPortraitKey)
			? currentPortraitKey
			: (portraitVideos[0]?.key ?? '');

		return {
			horizontalVideos,
			portraitVideos,
			otherItems,
			hasMultipleHorizontal,
			activeHorizontalKey,
			hasMultiplePortrait,
			activeVerticalKey,
			hasSideBySideGroups: horizontalVideos.length > 0 && portraitVideos.length > 0
		};
	}

	type MediaRenderBlock =
		| { key: string; kind: 'image'; item: Extract<ProjectTabMediaItem, { kind: 'image' }> }
		| {
				key: string;
				kind: 'videos';
				horizontal: Extract<ProjectTabMediaItem, { kind: 'video' }>[];
				portrait: Extract<ProjectTabMediaItem, { kind: 'video' | 'tiktok' }>[];
		  };

	function buildOrderedMediaBlocks(mediaItems: ProjectTabMediaItem[]): MediaRenderBlock[] {
		const blocks: MediaRenderBlock[] = [];

		for (const item of mediaItems) {
			if (item.kind === 'image') {
				blocks.push({ key: item.key, kind: 'image', item });
				continue;
			}

			const lastBlock = blocks[blocks.length - 1];
			if (item.kind === 'tiktok' || item.portrait) {
				if (lastBlock && lastBlock.kind === 'videos') {
					lastBlock.portrait.push(item);
				} else {
					blocks.push({
						key: `videos-${item.key}`,
						kind: 'videos',
						horizontal: [],
						portrait: [item]
					});
				}
			} else {
				if (lastBlock && lastBlock.kind === 'videos') {
					lastBlock.horizontal.push(item);
				} else {
					blocks.push({
						key: `videos-${item.key}`,
						kind: 'videos',
						horizontal: [item],
						portrait: []
					});
				}
			}
		}

		return blocks;
	}

	let tiktokMetaById: Record<string, { thumbnailUrl: string; title: string; username: string }> = {};
	const pendingTiktokFetches = new Set<string>();

		async function hydrateTikTokThumbnails(tab: ProjectTabView | null) {
		if (!tab || typeof window === 'undefined') return;

		for (const video of tab.tiktokVideos) {
			if (!video.videoId || tiktokMetaById[video.videoId] || pendingTiktokFetches.has(video.videoId)) {
				continue;
			}

			pendingTiktokFetches.add(video.videoId);
			const cleanUser = video.username.replace(/^@/, '');
			const fallbackUrl = cleanUser
					? 'https://tiktok.com@' +
						encodeURIComponent(cleanUser) +
						'/video/' +
						encodeURIComponent(video.videoId)
					: 'https://tiktok.com' + encodeURIComponent(video.videoId);
			const targetUrl = video.originalUrl || fallbackUrl;

			try {
				const response = await fetch(
					`/api/tiktok-oembed?url=${encodeURIComponent(targetUrl)}`
				);
				if (!response.ok) continue;

				const data = (await response.json()) as {
					thumbnail_url?: string;
					title?: string;
					author_name?: string;
					author_unique_id?: string;
				};

				if (data.thumbnail_url) {
					tiktokMetaById = {
						...tiktokMetaById,
						[video.videoId]: {
							thumbnailUrl: data.thumbnail_url,
							title: data.title || video.title,
							username: data.author_unique_id
								? `@${data.author_unique_id}`
								: data.author_name || video.username
						}
					};
				}
			} catch (error) {
				console.warn('Não foi possível obter a thumbnail do TikTok.', error);
			} finally {
				pendingTiktokFetches.delete(video.videoId);
			}
		}
	}



	$: hydrateTikTokThumbnails(activeProjectTab);


	function getProjectTabs(project: ProjectEntry): ProjectTabView[] {
	
		const slicesByTab = [
			project.tabSlices.outcome,
			project.tabSlices.context,
			project.tabSlices.process
		];
		const tabCount = Math.max(defaultTabLabels.length, project.tabs.length);

		return Array.from({ length: tabCount }, (_, index) => {
			const tab = project.tabs[index] as ProjectTabEntryWithMedia | undefined;
			const defaultLabel = defaultTabLabels[index];
			const englishLabel =
				tab?.tab_label_en || defaultLabel?.en || `Section ${index + 1}`;
			const portugueseLabel =
				tab?.tab_label_en || defaultLabel?.pt || `Seção ${index + 1}`;

						const imagesBlocks = Array.isArray(tab?.images) ? tab.images : [];
			const imageItems: ProjectTabMediaItem[] = imagesBlocks.flatMap((block, idx) =>
				block.type === 'image' && block.url
					? [
							{
								key: `image${idx + 1}`,
								kind: 'image',
								url: block.url,
								alt: block.alt || ''
							}
						]
					: []
			);

			const groupedVideos = Array.isArray(tab?.videos) ? tab.videos : [];
			const videoItems: ProjectTabMediaItem[] = groupedVideos.flatMap((video, idx) =>
				video && isFilled.link(video) && video.url
					? [
							{
								key: `video${idx + 1}`,
								kind: 'video',
								url: video.url,
								portrait: isPortraitVideo(video.url)
							}
						]
					: []
			);

			const groupedTiktoks = Array.isArray(tab?.tiktoks) ? tab.tiktoks : [];
			const tiktokEntries = groupedTiktoks.flatMap((link, idx) => {
				if (!link || !isFilled.link(link) || !link.url) return [];
				const details = getTikTokDetails(link.url);
				if (!details) return [];
				return [
					{
						key: `tiktok${idx + 1}`,
						video: {
							videoId: details.videoId,
							username: details.username ? `@${details.username}` : '@osunga',
							title: 'TikTok video',
							richText: null,
							thumbnailUrl: '',
							caption: null,
							originalUrl: link.url
						}
					}
				];
			});
			const tiktokItems: ProjectTabMediaItem[] = tiktokEntries.map(({ key, video }) => ({
				key,
				kind: 'tiktok',
				video
			}));

			const allItems = [...imageItems, ...videoItems, ...tiktokItems];
			const itemsByKey = new Map(allItems.map((item) => [item.key, item]));
			const orderedItems: ProjectTabMediaItem[] = [];
			const usedKeys = new Set<string>();

			const mediaOrderField: unknown = tab?.media_order;
			const rawMediaOrder =
				typeof mediaOrderField === 'string'
					? mediaOrderField
					: Array.isArray(mediaOrderField)
						? mediaOrderField
								.map((block: unknown) =>
									isRecord(block) && typeof block.text === 'string' ? block.text : ''
								)
								.join(',')
						: '';

			if (rawMediaOrder) {
				for (const token of rawMediaOrder.split(',')) {
					const normalized = normalizeMediaKey(token);
					const item = itemsByKey.get(normalized);
					if (item && !usedKeys.has(item.key)) {
						orderedItems.push(item);
						usedKeys.add(item.key);
					}
				}
			}


			for (const item of allItems) {
				if (!usedKeys.has(item.key)) {
					orderedItems.push(item);
				}
			}

			return {
				id: tab ? `prismic-${index}` : `default-${index}`,
				labelEn: englishLabel,
				labelPt: portugueseLabel,
				content: tab?.content ?? null,
				mediaItems: orderedItems,
				collapseOtherVideos: Boolean(tab?.collapse_other_videos),
				tiktokVideos: tiktokEntries.map((entry) => entry.video),
				slices: slicesByTab[index] ?? [],
				legacyContent: index === 0 && project.tabs.length === 0
			};
		});
	}

	function getVideoEmbedUrl(value: string) {
		try {
			const url = new URL(value);
			if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
			const hostname = url.hostname.toLowerCase();
			if (hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com')) {
				const videoId = url.pathname.match(/\/video\/(\d+)/)?.[1];
				return videoId ? `https://www.tiktok.com/embed/v2/${videoId}` : '';
			}
			if (
				['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(
					hostname
				)
			) {
				const pathMatch = url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/);
				const videoId = url.searchParams.get('v') || pathMatch?.[1];
				return videoId
					? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`
					: '';
			}
			if (hostname === 'youtu.be') {
				const videoId = url.pathname.split('/').filter(Boolean)[0];
				return videoId
					? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`
					: '';
			}
			if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(hostname)) {
				const videoId = url.pathname.split('/').filter(Boolean).pop();
				return videoId && /^\d+$/.test(videoId) ? `https://player.vimeo.com/video/${videoId}` : '';
			}
		} catch {
			return '';
		}
		return '';
	}

	function isTikTokVideo(value: string) {
		return Boolean(getTikTokDetails(value));
	}

	function isPortraitVideo(value: string) {
		if (isTikTokVideo(value)) return true;
		try {
			const url = new URL(value);
			const hostname = url.hostname.toLowerCase();
			return (
				(hostname === 'youtube.com' ||
					hostname.endsWith('.youtube.com') ||
					hostname.endsWith('youtube-nocookie.com')) &&
				url.pathname.startsWith('/shorts/')
			);
		} catch {
			return false;
		}
	}


	function getTikTokDetails(value: string) {
		try {
			const url = new URL(value);
			if (
				(url.protocol !== 'https:' && url.protocol !== 'http:') ||
				(url.hostname !== 'tiktok.com' && !url.hostname.toLowerCase().endsWith('.tiktok.com'))
			) {
				return null;
			}
			const match = url.pathname.match(/^\/(?:@([^/]+)\/)?video\/(\d+)/);
			return match ? { username: match[1] ?? '', videoId: match[2] } : null;
		} catch {
			return null;
		}
	}

	function defaultRotation(item: SceneItem): RotationDegrees {
		return item.startingRotation ?? { x: 0, y: 0, z: 0 };
	}

	function isRecord(value: unknown): value is Record<string, unknown> {
		return typeof value === 'object' && value !== null;
	}

	function registerSpecGlossFallback(loader: GLTFLoader) {
		loader.register((parser) => ({
			name: 'KHR_materials_pbrSpecularGlossiness',
			beforeRoot() {
				const document: unknown = parser.json;
				if (!isRecord(document) || !Array.isArray(document.materials)) return null;

				for (const entry of document.materials) {
					if (!isRecord(entry) || !isRecord(entry.extensions)) continue;
					const extension = entry.extensions.KHR_materials_pbrSpecularGlossiness;
					if (!isRecord(extension)) continue;

					const diffuseTexture = extension.diffuseTexture;
					if (isRecord(diffuseTexture) && typeof diffuseTexture.index === 'number') {
						const diffuseFactor = extension.diffuseFactor;
						const baseColorFactor =
							Array.isArray(diffuseFactor) &&
							diffuseFactor.every((value) => typeof value === 'number')
								? diffuseFactor
								: [1, 1, 1, 1];
						entry.pbrMetallicRoughness = {
							baseColorFactor,
							baseColorTexture: { index: diffuseTexture.index },
							metallicFactor: 0,
							roughnessFactor: 1
						};
					}

					delete entry.extensions.KHR_materials_pbrSpecularGlossiness;
					if (Object.keys(entry.extensions).length === 0) delete entry.extensions;
				}

				for (const key of ['extensionsUsed', 'extensionsRequired']) {
					const extensions = document[key];
					if (Array.isArray(extensions)) {
						document[key] = extensions.filter(
							(extension) => extension !== 'KHR_materials_pbrSpecularGlossiness'
						);
					}
				}

				return null;
			}
		}));
	}

	function readStartingRotations() {
		const defaults: Record<string, RotationDegrees> = {};
		const rotatableItems = sceneItems.filter((item) => item.model !== null);
		for (const item of rotatableItems) defaults[item.id] = defaultRotation(item);

		try {
			const serialized = window.localStorage.getItem(rotationStorageKey);
			if (!serialized) return defaults;
			const parsed: unknown = JSON.parse(serialized);
			if (!isRecord(parsed)) throw new TypeError('Saved starting rotations must be an object.');

			const savedRotations: Record<string, RotationDegrees> = {};
			for (const item of rotatableItems) {
				const savedValue = parsed[item.id];
				const value: Record<string, unknown> = isRecord(savedValue) ? savedValue : {};
				const fallback = defaults[item.id];
				const toDegrees = (axis: RotationAxis) =>
					typeof value[axis] === 'number' && Number.isFinite(value[axis])
						? THREE.MathUtils.clamp(Math.round(value[axis]), 0, 360)
						: fallback[axis];
				savedRotations[item.id] = {
					x: toDegrees('x'),
					y: toDegrees('y'),
					z: toDegrees('z')
				};
			}
			return savedRotations;
		} catch (error) {
			console.error('Could not read the saved portfolio object angles.', error);
			return defaults;
		}
	}

	function normalize(value: string) {
		return value
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '');
	}

	function findProject(item: SceneItem, projectEntries: ProjectEntry[] = projects) {
		const aliases = (item.aliases ?? []).map(normalize);
		const stableUids = new Set([item.id, ...aliases].map(normalize));
		const uidMatch = projectEntries.find((project) => stableUids.has(normalize(project.uid)));
		if (uidMatch) return uidMatch;

		return projectEntries.find((project) => {
			const searchable = [project.uid, project.title, ...project.tags].map(normalize);
			return aliases.some((alias) =>
				searchable.some((value) => value === alias || value.includes(alias))
			);
		});
	}

	function getHubProjects(
		hub: PortfolioHubContent | null,
		projectEntries: ProjectEntry[],
		defaultProjects: ProjectEntry[]
	): ProjectEntry[] {
		if (!hub?.useCustomProjectList) return defaultProjects;
		const seen = new Set<string>();
		return hub.projectCards.flatMap((card) => {
			const project = projectEntries.find(
				(entry) => (card.id && entry.id === card.id) || (card.uid && entry.uid === card.uid)
			);
			if (!project || seen.has(project.uid)) return [];
			seen.add(project.uid);
			return [{ ...project, summary: card.summary || project.summary }];
		});
	}

	function openItem(item: SceneItem) {
		closePeekImage();
		activeItem = item;
		activeProject =
			item.kind === 'project' || item.kind === 'sample'
				? (findProject(item) ?? (item.kind === 'sample' ? createSampleProject(item) : null))
				: null;
		activeProjectTabIndex = 0;
		activeVideoKey = '';
		activePortraitKey = '';
		requestAnimationFrame(() => updateSceneLayout(activeItem, sceneItems));
	}

	function createSampleProject(item: SceneItem): ProjectEntry {
		return {
			id: item.id,
			uid: item.aliases?.[0] ?? item.id,
			title: isPortuguese ? item.titlePt : item.titleEn,
			date: null,
			tags: item.aliases ?? [],
			summary: '',
			description: '',
			image: '',
			tabs: [],
			tabSlices: { outcome: [], context: [], process: [] }
		};
	}

	function openItemById(id: string) {
		const item = sceneItems.find((candidate) => candidate.id === id);
		if (item) openItem(item);
	}

	function showProject(project: ProjectEntry) {
		closePeekImage();
		activeProject = project;
		activeProjectTabIndex = 0;
		activeVideoKey = '';
		activePortraitKey = '';
	}

	function backToAllObjects() {
		closePeekImage();
		activeItem = null;
		activeProject = null;
		hoveredId = null;
	}

	function getEmailAddress(value: string) {
		if (!value.toLowerCase().startsWith('mailto:')) return '';
		return decodeURIComponent(value.slice(7).split('?')[0]);
	}

	function getEmailHref(subject: string) {
		if (!contactEmail) return emailUrl;
		return `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}`;
	}

	function updateHoverLabelPosition(event: MouseEvent | PointerEvent) {
		if (!stage) return;
		const bounds = stage.getBoundingClientRect();
		hoverLabelPosition = {
			x: THREE.MathUtils.clamp(
				event.clientX - bounds.left + 14,
				8,
				Math.max(8, bounds.width - 310)
			),
			y: THREE.MathUtils.clamp(event.clientY - bounds.top + 14, 8, Math.max(8, bounds.height - 76))
		};
	}

	function getMainPosition(index: number, count: number, width: number, height: number) {
		if (width < layout.mobileBreakpoint) {
			const columns = Math.min(count, 2);
			const column = index % columns;
			const row = Math.floor(index / columns);
			const rows = Math.ceil(count / columns);
			return {
				x: (column + 0.5) * (width / columns),
				y: ((row + 0.5) / rows) * height
			};
		}

		return {
			x: width * 0.206 + ((index + 0.5) / count) * width * 0.588,
			y: height * (index % 2 === 0 ? 0.58 : 0.4) - layout.desktopObjectVerticalOffset
		};
	}

	function getRailPosition(
		index: number,
		count: number,
		width: number,
		height: number,
		selectedItem: SceneItem | null = activeItem
	) {
		if (width < layout.mobileBreakpoint) {
			const safeAreaBottom = getMobileSafeAreaBottom();
			if (index === 0) {
				const inlinePosition = inlineSelectedModel ? getInlineModelPosition(width) : null;
				if (inlinePosition) return inlinePosition;
				const stageTop = stageViewportTop - (canvas?.getBoundingClientRect().top ?? 0);
				const rowHeight =
					selectedItem?.kind === 'contact'
						? layout.contactObjectRowHeight
						: layout.selectedObjectRowHeight;
				return { x: width / 2, y: stageTop + rowHeight / 2 };
			}
			return {
				x: ((index - 0.5) / 4) * width,
				y: height - safeAreaBottom - layout.objectNavigationHeight / 2
			};
		}
		const progress = count > 1 ? index / (count - 1) : 0.5;
		return {
			x: Math.min(74, width * 0.5),
			y: (-0.07 + progress * 0.66) * height - layout.desktopObjectVerticalOffset
		};
	}

	function getMobileSafeAreaBottom() {
		if (typeof window === 'undefined' || !stage) return 0;
		const safeAreaBottom = Number.parseFloat(
			window.getComputedStyle(stage).getPropertyValue('--mobile-safe-bottom')
		);
		return Number.isFinite(safeAreaBottom) ? safeAreaBottom : 0;
	}

	function getInlineModelPosition(width: number) {
		const tabs = mobileModelAnchor?.querySelector<HTMLElement>('.project-tabs');
		const lastTab = tabs?.lastElementChild;
		const tabBounds = lastTab?.getBoundingClientRect();
		const anchorBounds = mobileModelAnchor?.getBoundingClientRect();
		const canvasBounds = canvas?.getBoundingClientRect();
		if ((!anchorBounds && !tabBounds) || !canvasBounds) return null;
		const isProjectTabView = activeProjectTabs.length > 0;
		const diameter = isProjectTabView
			? layout.inlineSelectedObjectDiameter
			: layout.inlineObjectDiameter;
		const halfModel = diameter / 2;
		const targetX = tabBounds
			? tabBounds.right - canvasBounds.left + halfModel + 8
			: (anchorBounds?.right ?? canvasBounds.right) - canvasBounds.left - halfModel;
		const targetY = tabBounds
			? tabBounds.top - canvasBounds.top + tabBounds.height / 2
			: anchorBounds
				? anchorBounds.top - canvasBounds.top + anchorBounds.height / 2
				: 0;
		return {
			x: THREE.MathUtils.clamp(targetX, halfModel, width - halfModel),
			y: targetY - (width >= layout.mobileBreakpoint ? layout.desktopObjectVerticalOffset : 0)
		};
	}

	function getInlineModelBackStyle() {
		const position = getInlineModelPosition(stageWidth);
		const canvasBounds = canvas?.getBoundingClientRect();
		const stageBounds = stage?.getBoundingClientRect();
		if (!position || !canvasBounds || !stageBounds) return '';
		const diameter = activeProjectTabs.length
			? layout.inlineSelectedObjectDiameter
			: layout.inlineObjectDiameter;
		return [
			`left:${position.x + canvasBounds.left - stageBounds.left}px`,
			`top:${position.y + canvasBounds.top - stageBounds.top}px`,
			`--inline-model-button-size:${diameter}px`
		].join(';');
	}

	function getDesktopObjectTargetStyle(
		index: number,
		count: number,
		selectedItem: SceneItem | null
	) {
		const position = getRailPosition(index, count, stageWidth, stageHeight, selectedItem);
		const canvasBounds = canvas?.getBoundingClientRect();
		const stageBounds = stage?.getBoundingClientRect();
		if (!canvasBounds || !stageBounds) return '';
		return [
			`left:${position.x + canvasBounds.left - stageBounds.left}px`,
			`top:${position.y + canvasBounds.top - stageBounds.top}px`,
			`--desktop-object-target-diameter:${layout.desktopRailTargetDiameter}px`
		].join(';');
	}

	function syncStageSize() {
		if (!canvas) return false;
		const bounds = canvas.getBoundingClientRect();
		const resized = stageWidth !== bounds.width || stageHeight !== bounds.height;
		if (stageWidth !== bounds.width) stageWidth = bounds.width;
		if (stageHeight !== bounds.height) stageHeight = bounds.height;
		const stageBounds = stage.getBoundingClientRect();
		if (stageViewportTop !== stageBounds.top) stageViewportTop = stageBounds.top;
		const needsStickyRail = stageBounds.height > bounds.height + 1;
		if (stageContentIsScrollable !== needsStickyRail) {
			stageContentIsScrollable = needsStickyRail;
		}
		return resized;
	}

	function screenToWorld(x: number, y: number, width: number, height: number) {
		const visibleHeight =
			2 * cameraDistance * Math.tan(THREE.MathUtils.degToRad(cameraFieldOfView / 2));
		const visibleWidth = visibleHeight * (width / height);
		return {
			x: (x / width - 0.5) * visibleWidth,
			y: (0.5 - y / height) * visibleHeight
		};
	}

	function faceFlatModel(model: THREE.Group, size: THREE.Vector3) {
		const dimensions = [size.x, size.y, size.z];
		const largestSide = Math.max(...dimensions);
		const smallestSide = Math.min(...dimensions);
		if (!largestSide || smallestSide / largestSide > 0.3) return;

		if (size.y === smallestSide) model.rotation.x += Math.PI / 2;
		else if (size.x === smallestSide) model.rotation.y += Math.PI / 2;
		model.updateMatrixWorld(true);
	}

	function getGeometryStyle(item: SceneItem) {
		const index = sceneItems.findIndex((candidate) => candidate.id === item.id);
		const columns = Math.min(sceneItems.length, 2);
		const rows = Math.ceil(sceneItems.length / columns);
		const mobileColumn = index % columns;
		const mobileRow = Math.floor(index / columns);
		const mainX = 20.6 + ((index + 0.5) / sceneItems.length) * 58.8;
		const mainY = index % 2 === 0 ? 58 : 40;
		const labelAbove = index % 2 === 1;
		return [
			`--main-x:${mainX}%`,
			`--main-y:${mainY}%`,
			`--label-y:calc(${mainY}% ${labelAbove ? '-' : '+'} 6.5rem)`,
			`--label-shift:${labelAbove ? '-100%' : '0%'}`,
			`--main-x-mobile:${((mobileColumn + 0.5) / columns) * 100}%`,
			`--main-y-mobile:${((mobileRow + 0.5) / rows) * 100}%`
		].join(';');
	}
	function autoFlowMedia(node: HTMLElement) {
	const mediaContainer = node.querySelector<HTMLElement>('.project-tab-media');
	const richText = node.querySelector<HTMLElement>('.project-tab-richtext');
	const overflowContainer = node.querySelector<HTMLElement>('.project-tab-media-overflow');

	if (!mediaContainer || !richText || !overflowContainer) return;

	const entries = Array.from(
		mediaContainer.querySelectorAll<HTMLElement>(
			':scope > .project-tab-image, :scope > .project-tab-video, :scope > .project-tab-tiktok-row, :scope > .videos-split-wrapper'
		)
	).map((element) => ({
		element,
		parent: element.parentElement as HTMLElement
	}));

	if (entries.length <= 1) return;

	let frame = 0;

	function scheduleRecalculate() {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(recalculate);
	}

	function syncOverflowItemAspect(element: HTMLElement) {
		const trigger = element.querySelector<HTMLElement>('.peek-image-trigger');
		const img = element.querySelector<HTMLImageElement>('img');
		if (!trigger || !img) return;

		if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
			const exactWidth = `${(img.naturalWidth / img.naturalHeight) * 15.5}rem`;
			if (element.style.width !== exactWidth) element.style.width = exactWidth;
			if (trigger.style.width !== exactWidth) trigger.style.width = exactWidth;
		} else {
			img.addEventListener('load', scheduleRecalculate, { once: true });
		}
	}

	function recalculate() {
		overflowContainer!.style.position = '';
		overflowContainer!.style.top = '';
		overflowContainer!.style.marginBottom = '';

		for (const { element, parent } of entries) {
			if (element.parentElement !== parent) parent.appendChild(element);
			element.style.width = '';
			const trigger = element.querySelector<HTMLElement>('.peek-image-trigger');
			if (trigger) {
				trigger.style.width = '';
				trigger.style.aspectRatio = '';
			}
		}

		if (window.innerWidth < 700) return;

		const nodeRect = node.getBoundingClientRect();
		const nodeTop = nodeRect.top;
		const textBottom = richText!.getBoundingClientRect().bottom - nodeTop;
		let overflowStarted = false;

		entries.forEach(({ element }, index) => {
			if (index === 0) return;

			if (!overflowStarted) {
				const rect = element.getBoundingClientRect();
				const itemTop = rect.top - nodeTop;
				const itemTriggerPoint = itemTop + rect.height * 0.25;
				if (itemTriggerPoint >= textBottom) {
					overflowStarted = true;
				}
			}

			if (overflowStarted) {
				overflowContainer!.appendChild(element);
				syncOverflowItemAspect(element);
			}
		});

		const overflowChildren = Array.from(overflowContainer!.children) as HTMLElement[];
		if (overflowChildren.length > 0) {
			const mediaRect = mediaContainer!.getBoundingClientRect();
			const mediaBottom = mediaRect.bottom - nodeTop;
			const extraMediaHeight = mediaBottom - textBottom;

			if (extraMediaHeight > 4 && mediaRect.width > 0) {
				const gapPx = parseFloat(getComputedStyle(overflowContainer!).columnGap || '16') || 16;
				const usedWidth = overflowChildren.reduce(
					(total, child, idx) => total + child.getBoundingClientRect().width + (idx > 0 ? gapPx : 0),
					0
				);
				const availableLeftWidth = mediaRect.left - nodeRect.left - 24;

				if (usedWidth <= availableLeftWidth) {
					overflowContainer!.style.position = 'relative';
					overflowContainer!.style.top = `-${extraMediaHeight}px`;
					overflowContainer!.style.marginBottom = `-${extraMediaHeight}px`;
				}
			}
		}
	}

	const styleGuard = new MutationObserver(() => {
		if (window.innerWidth < 700) return;
		for (const child of Array.from(overflowContainer.children) as HTMLElement[]) {
			syncOverflowItemAspect(child);
		}
	});
	styleGuard.observe(overflowContainer, {
		subtree: true,
		attributes: true,
		attributeFilter: ['style']
	});

	const observer = new ResizeObserver(scheduleRecalculate);
	observer.observe(node);
	observer.observe(richText);
	observer.observe(mediaContainer);

	window.addEventListener('resize', scheduleRecalculate);
	recalculate();

	return {
		update() {
			scheduleRecalculate();
		},
		destroy() {
			cancelAnimationFrame(frame);
			styleGuard.disconnect();
			observer.disconnect();
			window.removeEventListener('resize', scheduleRecalculate);
		}
	};
}

	onMount(() => {
		let renderer: THREE.WebGLRenderer | undefined;
		let resizeObserver: ResizeObserver | undefined;
		let animationFrame = 0;
		let scrollLayoutFrame = 0;
		let disposed = false;
		let hoveredModel: THREE.Group | undefined;
		let draggingModel: THREE.Group | undefined;
		let draggingPointerId: number | undefined;
		let lastPointerX = 0;
		let lastPointerY = 0;
		let dragDistance = 0;
		let suppressClick = false;
		let clickSuppressionTimer: number | undefined;
		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(cameraFieldOfView, 1, 0.1, 100);
		const modelGroups = new Map<string, THREE.Group>();
		const raycaster = new THREE.Raycaster();
		const pointer = new THREE.Vector2();
		const clock = new THREE.Clock();
		const reducedMotion = window.matchMedia(reducedMotionQuery);
		let lastFocusedItemId: string | null = null;
		initialRotations = readStartingRotations();

		camera.position.set(0, 0, cameraDistance);
		scene.add(new THREE.HemisphereLight('#fff4dd', '#39415c', 2.4));

		const keyLight = new THREE.DirectionalLight('#fff0d6', 3.2);
		keyLight.position.set(-4, 6, 6);
		scene.add(keyLight);

		const rimLight = new THREE.PointLight('#8daaff', 16, 20);
		rimLight.position.set(4, 1, 3);
		scene.add(rimLight);

		function setGroupDimmed(group: THREE.Group, dimmed: boolean) {
			if (group.userData.dimmed === dimmed) return;
			group.userData.dimmed = dimmed;
			group.traverse((object) => {
				if (!(object instanceof THREE.Mesh)) return;
				const materials = Array.isArray(object.material) ? object.material : [object.material];
				for (const material of materials) {
					if (!('color' in material) || !(material.color instanceof THREE.Color)) continue;
					const originalColor = material.userData.portfolioOriginalColor;
					if (!(originalColor instanceof THREE.Color)) {
						material.userData.portfolioOriginalColor = material.color.clone();
					}
					material.color.copy(material.userData.portfolioOriginalColor);
					if (dimmed) material.color.multiplyScalar(interaction.selectionBrightness);
				}
			});
		}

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
			console.error('Could not initialize the portfolio 3D scene.', error);
			loadError = true;
			loading = false;
		}

		function updateLayout(
			selectedItem: SceneItem | null = activeItem,
			layoutItems: SceneItem[] = sceneItems
		) {
			if (!renderer || !stage) return;
			if (mobileModelAnchor) resizeObserver?.observe(mobileModelAnchor);
			const canvasResized = syncStageSize();
			if (!stageWidth || !stageHeight) return;

			if (canvasResized) {
				camera.aspect = stageWidth / stageHeight;
				camera.updateProjectionMatrix();
				renderer.setSize(stageWidth, stageHeight, false);
			}

			const focused = selectedItem !== null;
			inlineModelBackStyle = inlineSelectedModel ? getInlineModelBackStyle() : '';
			if (focused && lastFocusedItemId !== selectedItem.id) {
				for (const group of modelGroups.values()) {
					group.userData.focusRotationReady = false;
					group.userData.focusRotationStartedAt = undefined;
				}
				lastFocusedItemId = selectedItem.id;
			} else if (!focused) {
				lastFocusedItemId = null;
			}
			const visibleItems = focused
				? [selectedItem, ...layoutItems.filter((item) => item.id !== selectedItem.id)]
				: layoutItems;
			desktopObjectTargets =
				focused && stageWidth >= layout.mobileBreakpoint
					? visibleItems.slice(1).map((item, index) => ({
							item,
							style: getDesktopObjectTargetStyle(index + 1, visibleItems.length, selectedItem)
						}))
					: [];
			for (const [id, group] of modelGroups) {
				const itemIndex = visibleItems.findIndex((item) => item.id === id);
				group.visible = itemIndex !== -1;
				if (!group.visible) continue;
				const isSelectedBackObject = focused && id === selectedItem.id;
				const isCenteredContact =
					focused &&
					stageWidth >= layout.mobileBreakpoint &&
					selectedItem.kind === 'contact' &&
					isSelectedBackObject;
				const inlinePosition =
					focused && isSelectedBackObject && inlineSelectedModel
						? getInlineModelPosition(stageWidth)
						: null;
				const position =
					inlinePosition ??
					(focused && stageWidth < layout.mobileBreakpoint
						? getRailPosition(itemIndex, visibleItems.length, stageWidth, stageHeight, selectedItem)
						: isCenteredContact
							? {
									x: stageWidth * 0.4,
									y: stageHeight * 0.3 - layout.desktopObjectVerticalOffset
								}
							: focused
								? getRailPosition(
										itemIndex,
										visibleItems.length,
										stageWidth,
										stageHeight,
										selectedItem
									)
								: getMainPosition(itemIndex, layoutItems.length, stageWidth, stageHeight));
				const worldPosition = screenToWorld(position.x, position.y, stageWidth, stageHeight);
				group.userData.baseX = worldPosition.x;
				group.userData.baseY = worldPosition.y;
				const isContactObject = isSelectedBackObject && selectedItem.kind === 'contact';
				const targetScale = focused
					? (isSelectedBackObject ? scale.selected : scale.rail) *
						scale.presentation *
						scale.content *
						(isContactObject ? scale.contactSelected : 1)
					: scale.overview;
				const inlineScale =
					inlineSelectedModel && isSelectedBackObject
						? activeProjectTabs.length
							? scale.inlineTabsFocused
							: stageWidth < layout.mobileBreakpoint
								? scale.inlineFocused
								: 1
						: 1;
				group.userData.targetScale =
					(focused && stageWidth < layout.mobileBreakpoint
						? targetScale * scale.mobileFocused
						: targetScale) * inlineScale;
				setGroupDimmed(group, isSelectedBackObject);
			}
		}

		updateSceneLayout = updateLayout;

		function handleWindowScroll() {
			if (scrollLayoutFrame) return;
			scrollLayoutFrame = requestAnimationFrame(() => {
				scrollLayoutFrame = 0;
				updateLayout(activeItem, sceneItems);
			});
		}

		window.addEventListener('scroll', handleWindowScroll, { passive: true });

		function modelAtPointer(event: PointerEvent) {
			const bounds = canvas.getBoundingClientRect();
			if (!bounds.width || !bounds.height) return undefined;
			pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
			pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);
			const hit = raycaster.intersectObjects([...modelGroups.values()], true)[0]?.object;
			let parent: THREE.Object3D | null = hit ?? null;
			while (parent && !(parent instanceof THREE.Group && parent.userData.itemId)) {
				parent = parent.parent;
			}
			return parent instanceof THREE.Group ? parent : undefined;
		}

		function setHoveredModel(nextModel: THREE.Group | undefined) {
			if (hoveredModel === nextModel) return;
			hoveredModel = nextModel;
			hoveredId = hoveredModel?.userData.itemId ?? null;
			canvas.style.cursor = hoveredModel ? 'grab' : 'default';
		}

		function handlePointerMove(event: PointerEvent) {
			if (draggingModel) {
				setHoveredModel(draggingModel);
				updateHoverLabelPosition(event);
				const deltaX = event.clientX - lastPointerX;
				const deltaY = event.clientY - lastPointerY;
				dragDistance += Math.abs(deltaX) + Math.abs(deltaY);
				const dragThreshold = event.pointerType === 'touch' ? 12 : 4;
				if (dragDistance > dragThreshold) {
					draggingModel.rotation.y += deltaX * interaction.dragRotationY;
					draggingModel.rotation.x += deltaY * interaction.dragRotationX;
				}
				lastPointerX = event.clientX;
				lastPointerY = event.clientY;
				return;
			}
			const model = modelAtPointer(event);
			setHoveredModel(model);
			if (model) updateHoverLabelPosition(event);
		}

		function handlePointerDown(event: PointerEvent) {
			const model = modelAtPointer(event);
			if (!model) return;
			setHoveredModel(model);
			updateHoverLabelPosition(event);
			draggingModel = model;
			draggingPointerId = event.pointerId;
			lastPointerX = event.clientX;
			lastPointerY = event.clientY;
			dragDistance = 0;
			if (event.pointerType !== 'touch') {
				canvas.setPointerCapture(event.pointerId);
			}
		}

		function handlePointerUp(event: PointerEvent) {
			if (!draggingModel || event.pointerId !== draggingPointerId) return;
			if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
			const tappedModel = draggingModel;
			const dragThreshold = event.pointerType === 'touch' ? 12 : 4;
			const wasTap = dragDistance <= dragThreshold;
			draggingModel = undefined;
			draggingPointerId = undefined;

			suppressClick = true;
			if (clickSuppressionTimer !== undefined) window.clearTimeout(clickSuppressionTimer);
			clickSuppressionTimer = window.setTimeout(() => {
				suppressClick = false;
				clickSuppressionTimer = undefined;
			}, 300);

			if (wasTap) {
				const itemId = tappedModel.userData.itemId;
				if (typeof itemId === 'string') {
					if (activeItem?.id === itemId) backToAllObjects();
					else openItemById(itemId);
				}
			}
		}


		function handleClick() {
			if (suppressClick) {
				suppressClick = false;
				if (clickSuppressionTimer !== undefined) {
					window.clearTimeout(clickSuppressionTimer);
					clickSuppressionTimer = undefined;
				}
				return;
			}
			const itemId = hoveredModel?.userData.itemId;
			if (typeof itemId !== 'string') return;
			if (activeItem?.id === itemId) backToAllObjects();
			else openItemById(itemId);
		}

		function handlePointerLeave() {
			if (!draggingModel) setHoveredModel(undefined);
		}

		function animate() {
			if (!renderer || disposed) return;
			const delta = Math.min(clock.getDelta(), 0.05);
			const time = clock.elapsedTime;
			for (const [id, group] of modelGroups) {
				if (!group.visible) continue;
				const index = sceneItems.findIndex((item) => item.id === id);
				const isHovered = id === hoveredId;
				const isSelectedBackObject = activeItem?.id === id;
				const isAnimatedContact = isSelectedBackObject && activeItem?.kind === 'contact';
				const followsTabs =
					inlineSelectedModel && isSelectedBackObject && activeProjectTabs.length > 0;
				if (followsTabs && typeof group.userData.focusRotationStartedAt !== 'number') {
					group.userData.focusRotationStartedAt = time;
				}
				const tabMotionTime = followsTabs
					? time - Number(group.userData.focusRotationStartedAt)
					: 0;
				const baseY = Number(group.userData.baseY || 0);
				const verticalBob = activeItem ? motion.focusedVerticalBob : motion.overviewVerticalBob;
				const targetY =
					baseY +
					(reducedMotion.matches
						? 0
						: followsTabs
							? Math.sin(tabMotionTime * motion.tabObjectRotationSpeed) *
								motion.tabObjectVerticalBob
							: isSelectedBackObject && !isAnimatedContact
								? 0
								: Math.sin(time * 0.9 + index * 1.7) * verticalBob);
				const targetScale =
					Number(group.userData.targetScale || 1) * (isHovered ? interaction.hoverScale : 1);
				const initialRotation = group.userData.initialRotation as {
					x: number;
					y: number;
					z: number;
				};
				if (followsTabs) {
					group.position.set(Number(group.userData.baseX || 0), targetY, group.position.z);
					group.scale.setScalar(targetScale);
				} else {
					group.position.x = THREE.MathUtils.damp(
						group.position.x,
						Number(group.userData.baseX || 0),
						8,
						delta
					);
					group.position.y = THREE.MathUtils.damp(group.position.y, targetY, 8, delta);
					group.scale.setScalar(THREE.MathUtils.damp(group.scale.x, targetScale, 10, delta));
				}

				if (activeItem) {
					group.rotation.x = THREE.MathUtils.damp(group.rotation.x, initialRotation.x, 6, delta);
					group.rotation.y =
						isAnimatedContact && !reducedMotion.matches
							? initialRotation.y + time * motion.contactRotationY
							: followsTabs && !reducedMotion.matches
								? initialRotation.y +
									Math.sin(tabMotionTime * motion.tabObjectRotationSpeed) *
										THREE.MathUtils.degToRad(motion.tabObjectYawDegrees)
								: THREE.MathUtils.damp(group.rotation.y, initialRotation.y, 6, delta);
					if (isSelectedBackObject) {
						group.rotation.z =
							followsTabs && !reducedMotion.matches
								? initialRotation.z +
									Math.sin(tabMotionTime * motion.tabObjectRotationSpeed) *
										THREE.MathUtils.degToRad(motion.focusedRollDegrees)
								: THREE.MathUtils.damp(group.rotation.z, initialRotation.z, 6, delta);
					} else {
						const rotationReturned =
							Math.abs(group.rotation.x - initialRotation.x) < 0.015 &&
							Math.abs(group.rotation.y - initialRotation.y) < 0.015 &&
							Math.abs(group.rotation.z - initialRotation.z) < 0.015;
						if (rotationReturned) group.userData.focusRotationReady = true;
						if (
							group.userData.focusRotationReady &&
							typeof group.userData.focusRotationStartedAt !== 'number'
						) {
							group.userData.focusRotationStartedAt = time;
						}
						if (group.userData.focusRotationReady && !reducedMotion.matches) {
							group.rotation.z =
								initialRotation.z +
								Math.sin((time - Number(group.userData.focusRotationStartedAt)) * 0.4) *
									THREE.MathUtils.degToRad(motion.focusedRollDegrees);
						} else {
							group.rotation.z = THREE.MathUtils.damp(
								group.rotation.z,
								initialRotation.z,
								6,
								delta
							);
						}
					}
				} else if (!activeItem && !isHovered && !reducedMotion.matches) {
					group.rotation.y += motion.overviewRotationY * (index % 2 === 0 ? 1 : -1);
				}
			}
			renderer.render(scene, camera);
			animationFrame = requestAnimationFrame(animate);
		}

		canvas.addEventListener('pointermove', handlePointerMove);
		canvas.addEventListener('pointerdown', handlePointerDown);
		canvas.addEventListener('pointerup', handlePointerUp);
		canvas.addEventListener('pointercancel', handlePointerUp);
		canvas.addEventListener('pointerleave', handlePointerLeave);
		canvas.addEventListener('click', handleClick);

		if (renderer) {
			const loader = new GLTFLoader();
			const dracoLoader = new DRACOLoader();
			dracoLoader.setDecoderPath('https://www.gstatic.com' + '/draco/versioned/decoders/1.5.7/');
			loader.setDRACOLoader(dracoLoader);
			loader.setMeshoptDecoder(MeshoptDecoder);
			registerSpecGlossFallback(loader);
			Promise.all(
				sceneItems
					.filter((item): item is SceneItem & { model: string } => Boolean(item.model))
					.map(async (item) => {
						const gltf = await loader.loadAsync(item.model);
						const model = gltf.scene;
						if (item.id === 'indie-game-launch') {
							model.traverse((object) => {
								if (!(object instanceof THREE.Mesh)) return;
								const materials = Array.isArray(object.material)
									? object.material
									: [object.material];
								for (const material of materials) {
									material.transparent = false;
									material.alphaTest = 0.5;
									material.depthWrite = true;
									material.needsUpdate = true;
								}
							});
						}
						const bounds = new THREE.Box3().setFromObject(model);
						const size = bounds.getSize(new THREE.Vector3());
						const originalLargestSide = Math.max(size.x, size.y, size.z);
						if (!Number.isFinite(originalLargestSide) || originalLargestSide <= 0) {
							throw new Error(`The model has invalid dimensions: ${item.model}`);
						}

						faceFlatModel(model, size);
						const orientedBounds = new THREE.Box3().setFromObject(model);
						const orientedSize = orientedBounds.getSize(new THREE.Vector3());
						const largestSide = Math.max(orientedSize.x, orientedSize.y, orientedSize.z);
						model.scale.setScalar((item.targetSize ?? 1.8) / largestSide);
						const centeredBounds = new THREE.Box3().setFromObject(model);
						model.position.sub(centeredBounds.getCenter(new THREE.Vector3()));

						const group = new THREE.Group();
						group.userData.itemId = item.id;
						group.userData.baseScale = 1;
						group.userData.targetScale = 1;
						const startingRotation = initialRotations[item.id] ?? defaultRotation(item);
						const initialRotation = {
							x: THREE.MathUtils.degToRad(startingRotation.x),
							y: THREE.MathUtils.degToRad(startingRotation.y),
							z: THREE.MathUtils.degToRad(startingRotation.z)
						};
						group.rotation.set(initialRotation.x, initialRotation.y, initialRotation.z);
						group.userData.initialRotation = initialRotation;
						group.add(model);
						modelGroups.set(item.id, group);
						scene.add(group);
					})
			)
				.then(() => {
					if (disposed) return;
					loading = false;
					updateSceneLayout(activeItem, sceneItems);
					animate();
				})
				.catch((error: unknown) => {
					if (disposed) return;
					console.error('Could not load a portfolio 3D model.', error);
					loadError = true;
					loading = false;
				});

			resizeObserver = new ResizeObserver(() => updateSceneLayout(activeItem, sceneItems));
			resizeObserver.observe(stage);
			resizeObserver.observe(canvas);
		}

		return () => {
			disposed = true;
			cancelAnimationFrame(animationFrame);
			if (scrollLayoutFrame) cancelAnimationFrame(scrollLayoutFrame);
			window.removeEventListener('scroll', handleWindowScroll);
			resizeObserver?.disconnect();
			canvas.removeEventListener('pointermove', handlePointerMove);
			canvas.removeEventListener('pointerdown', handlePointerDown);
			canvas.removeEventListener('pointerup', handlePointerUp);
			canvas.removeEventListener('pointercancel', handlePointerUp);
			canvas.removeEventListener('pointerleave', handlePointerLeave);
			canvas.removeEventListener('click', handleClick);
			if (clickSuppressionTimer !== undefined) window.clearTimeout(clickSuppressionTimer);
			renderer?.dispose();
			scene.traverse((object) => {
				if (!(object instanceof THREE.Mesh)) return;
				object.geometry.dispose();
				const materials = Array.isArray(object.material) ? object.material : [object.material];
				materials.forEach((material) => material.dispose());
			});
		};
	});
</script>

<svelte:window
	on:keydown={handlePeekKeydown}
	on:scroll|passive={handlePeekScroll}
	on:click={handlePeekOutsideClick}
/>

<section
	class="portfolio-page"
	aria-label={isPortuguese ? 'Portfólio interativo' : 'Interactive portfolio'}
>
	<header class:selection={!activeItem} class="portfolio-heading">
		<h1>
			<a
				href="/"
				aria-label={isPortuguese ? 'Voltar à escolha de portfólio' : 'Back to portfolio selection'}
				>{name}</a
			>
		</h1>
		<p>{role}</p>
		{#if !activeItem}
			{#if portfolioHub?.selectionIntro && isFilled.richText(portfolioHub.selectionIntro)}
				<div class="portfolio-intro">
					<PrismicRichText field={portfolioHub.selectionIntro} />
				</div>
			{/if}
			{#if downloadResumeLink && isFilled.link(downloadResumeLink)}
				<div class="portfolio-resume">
					<Button linkField={downloadResumeLink} label={downloadResumeLabel} icon={IconDownload} />
				</div>
			{/if}
			<span class="portfolio-instruction portfolio-instruction-mobile"
				>{isPortuguese
					? 'Explore os objetos e escolha o que deseja ver.'
					: 'Explore the objects and choose what you would like to see.'}</span
			>
		{/if}
	</header>

	<div
		class:focused={activeItem !== null}
		class:contact-focused={activeItem?.kind === 'contact'}
		class:inline-model={inlineSelectedModel}
		class:scrollable={activeItem !== null && stageContentIsScrollable}
		class="portfolio-stage"
		class:is-open={Boolean(inlineSelectedModel)}
		style={`--mobile-selected-object-height:${layout.selectedObjectRowHeight}px;--mobile-contact-object-height:${layout.contactObjectRowHeight}px;--mobile-object-navigation-height:${layout.objectNavigationHeight}px;--desktop-contact-panel-offset-y:${layout.desktopContactPanelOffsetY}px`}
		bind:this={stage}
	>
		<canvas
			bind:this={canvas}
			class="portfolio-canvas"
			aria-label={isPortuguese ? 'Objetos 3D navegáveis' : 'Interactive 3D objects'}
		></canvas>

		{#if inlineSelectedModel}
			<button
				class="inline-model-back"
				style={inlineModelBackStyle}
				type="button"
				aria-label={isPortuguese ? 'Voltar aos objetos' : 'Back to objects'}
				on:click={backToAllObjects}
			></button>
		{/if}

		{#if activeItem && stageWidth >= layout.mobileBreakpoint}
			<nav
				class="desktop-object-targets"
				aria-label={isPortuguese ? 'Navegação entre objetos' : 'Object navigation'}
			>
				{#each desktopObjectTargets as target (target.item.id)}
					<button
						class="desktop-object-target"
						style={target.style}
						type="button"
						aria-label={itemLabels[target.item.id]}
						title={itemLabels[target.item.id]}
						on:click={() => openItem(target.item)}
					></button>
				{/each}
			</nav>
		{/if}

		{#if activeItem && !inlineSelectedModel}
			<div class="mobile-selected-object-row" aria-hidden="true"></div>
		{/if}

		{#if !activeItem}
			<div class="object-labels" aria-hidden="true">
				{#each sceneItems as item (item.id)}
					<span class="object-label" style={getGeometryStyle(item)}>
						{itemLabels[item.id]}
					</span>
				{/each}
			</div>
		{/if}

		{#if loading}
			<p class="scene-status" role="status">
				{isPortuguese ? 'Carregando os objetos 3D…' : 'Loading 3D objects…'}
			</p>
		{:else if loadError}
			<p class="scene-status error" role="alert">
				{isPortuguese
					? 'Alguns objetos não puderam ser carregados.'
					: 'Some objects could not be loaded.'}
			</p>
		{/if}

		{#if hoveredId}
			{@const hoveredItem = sceneItems.find((item) => item.id === hoveredId)}
			{#if hoveredItem}
				{#key hoveredItem.id}
					<aside
						transition:fade={{ duration: 180 }}
						class="hover-label"
						style={`left:${hoverLabelPosition.x}px;top:${hoverLabelPosition.y}px`}
						aria-live="polite"
					>
						{itemLabels[hoveredItem.id]}
					</aside>
				{/key}
			{/if}
		{/if}

		{#if activeItem}
			<nav
				class="object-rail"
				aria-label={isPortuguese ? 'Navegação entre objetos' : 'Object navigation'}
			>
				<button class="back-button" type="button" on:click={backToAllObjects}>
					{isPortuguese ? 'Voltar' : 'Back'}
				</button>
				{#each otherItems as item (item.id)}
					<button
						class="rail-item"
						type="button"
						aria-label={itemLabels[item.id]}
						on:click={() => openItem(item)}
					>
						{itemLabels[item.id]}
					</button>
				{/each}
			</nav>

			<section
				class:contact-window={activeItem.kind === 'contact'}
				class="content-window"
				aria-label={itemLabels[activeItem.id]}
			>
				<div class:contact-content={activeItem.kind === 'contact'} class="content-window-body">
					{#if activeItem.kind === 'contact'}
						<p class="content-eyebrow">{isPortuguese ? 'VAMOS CONVERSAR' : 'LET’S CONNECT'}</p>
						<h2>{itemLabels[activeItem.id]}</h2>
						{#if contactEmail}
							<p class="contact-email">{contactEmail}</p>
							<a
								class="email-link"
								href={getEmailHref(isPortuguese ? 'Contato pelo portfólio' : 'Portfolio contact')}
							>
								<IconEmail />
								{isPortuguese ? 'Enviar e-mail' : 'Send an email'}
							</a>
						{/if}
						<div class="contact-socials">
							{#if linkedinUrl}
								<a
									href={linkedinUrl}
									target="_blank"
									rel="noopener noreferrer"
									aria-label="LinkedIn"
								>
									<IconLinkedin /> LinkedIn
								</a>
							{/if}
							{#if youtubeUrl}
								<a href={youtubeUrl} target="_blank" rel="noopener noreferrer" aria-label="YouTube">
									<IconYoutube /> YouTube
								</a>
							{/if}
						</div>
										{:else if activeItem.kind === 'projects' && !activeProject}
						<header class="project-detail-header mobile-model-anchor" bind:this={mobileModelAnchor}>
							<p class="content-eyebrow">
								{portfolioHub?.eyebrow || (isPortuguese ? 'PORTFÓLIO' : 'PORTFOLIO')}
							</p>
							<h2>{itemLabels[activeItem.id]}</h2>
							{#if portfolioHub?.subtitle}
								<p class="project-hub-subtitle">{portfolioHub.subtitle}</p>
							{/if}
						</header>
						<div
							class="project-hub-layout"
							class:with-copy={portfolioHub?.content && isFilled.richText(portfolioHub.content)}
							class:with-media={Boolean(portfolioHub?.image || portfolioHub?.videoUrl)}
						>
							{#if portfolioHub?.image || portfolioHub?.videoUrl}
								<div class="project-hub-media">
									{#if portfolioHub?.image}
										{@const hubPeekKey = `hub-${activeItem.id}`}
										{@const isPeeking = peekImageKey === hubPeekKey}
										<figure
											class="project-hub-image peek-image-container"
											class:is-peeking={isPeeking}
											style={peekStyles[hubPeekKey]}
										>
											<button
												type="button"
												class="peek-image-trigger"
												aria-expanded={isPeeking}
												aria-label={isPeeking
													? isPortuguese
														? 'Reduzir imagem'
														: 'Shrink image'
													: isPortuguese
														? 'Ampliar imagem'
														: 'Enlarge image'}
												on:click|stopPropagation={(event) => togglePeekImage(hubPeekKey, event)}
											>
												<img
													src={portfolioHub.image.url}
													alt={portfolioHub.image.alt}
													loading="lazy"
												/>
											</button>
										</figure>
									{/if}
									{#if portfolioHub?.videoUrl}
										{@const videoEmbedUrl = getVideoEmbedUrl(portfolioHub.videoUrl)}
										{#if videoEmbedUrl}
											<div
												class="project-tab-video"
												class:portrait-video={isTikTokVideo(portfolioHub.videoUrl)}
											>
												<iframe
													src={videoEmbedUrl}
													title={itemLabels[activeItem.id]}
													loading="lazy"
													allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
													allowfullscreen
												></iframe>
											</div>
										{:else}
											<p class="coming-soon">
												{isPortuguese
													? 'Formato de vídeo inválido ou não suportado.'
													: 'Invalid or unsupported video format.'}
											</p>
										{/if}
									{/if}
								</div>
							{/if}
							{#if portfolioHub?.content && isFilled.richText(portfolioHub.content)}
								<div class="project-hub-content prose prose-lg max-w-none">
									<PrismicRichText field={portfolioHub.content} />
								</div>
							{/if}
						</div>
						{#if portfolioHub?.slices.length}
							<div class="portfolio-hub-slices prose prose-lg max-w-none">
								<PortfolioProjectSlices slices={portfolioHub.slices} {lang} />
							</div>
						{/if}
						{#if !portfolioHub?.slices.some((slice) => slice.slice_type === 'content_index')}
							{#if hubProjects.length}
								<div class="project-list">
									{#each hubProjects as project (project.uid)}
										<button
											class="project-card"
											type="button"
											on:click={() => showProject(project)}
										>
											{#if project.image}
												<img src={project.image} alt="" loading="lazy" />
											{/if}
											<span>
												<strong>{project.title}</strong>
												{#if project.summary}<small>{project.summary}</small>{/if}
											</span>
											<span aria-hidden="true">↗</span>
										</button>
									{/each}
								</div>
							{:else}
								<p>
									{isPortuguese
										? 'Novos projetos serão adicionados em breve.'
										: 'New projects will be added soon.'}
								</p>
							{/if}
						{/if}
					{:else if activeProject}
						<div class="project-detail">
							<header
								class="project-detail-header mobile-model-anchor"
								bind:this={mobileModelAnchor}
							>
								<h2>{activeProject.title}</h2>
								{#if activeProjectTabs.length}
									<div
										class="project-tabs"
										role="tablist"
										aria-label={isPortuguese ? 'Seções do projeto' : 'Project sections'}
									>
										{#each activeProjectTabs as tab, index (tab.id)}
											<button
												id={`project-tab-${index}`}
												class:active={index === activeProjectTabIndex}
												class="project-tab rounded px-3 py-2 text-sm font-bold transition-colors"
												type="button"
												role="tab"
												aria-selected={index === activeProjectTabIndex}
												aria-controls="project-tab-panel"
												on:click={() => {
													activeProjectTabIndex = index;
													activeVideoKey = '';
													activePortraitKey = '';
												}}
											>
												{activeProjectTabLabels[index]}
											</button>
										{/each}
									</div>
								{/if}
							</header>
							<div
								id="project-tab-panel"
								class="project-tab-panel"
								role="tabpanel"
								aria-labelledby={`project-tab-${activeProjectTabIndex}`}
							>
								{#if activeProjectTab?.legacyContent && !activeProjectTab.slices.length}
									<p class="coming-soon">
										{isPortuguese
											? 'O conteúdo desta seção será publicado em breve.'
											: 'Content for this section will be added soon.'}
									</p>
								{:else if activeProjectTab}
									{@const mediaState = getTabMediaState(
										activeProjectTab,
										activeVideoKey,
										activePortraitKey
									)}
									{#key `${activeProject.uid}-${activeProjectTabIndex}-${activeVideoKey}-${activePortraitKey}`}
										<div
											class="project-tab-layout"
											use:autoFlowMedia
											class:with-copy={Boolean(
												(activeProjectTab.content && isFilled.richText(activeProjectTab.content)) ||
													activeProjectTab.tiktokVideos.some(
														(video) => video.richText && isFilled.richText(video.richText)
													)
											)}
											class:with-media={activeProjectTab.mediaItems.length > 0}
											class:with-side-by-side-videos={mediaState.hasSideBySideGroups} class:has-portrait-grid={!mediaState.hasSideBySideGroups &&
	mediaState.portraitVideos.length > 1 &&
	!mediaState.hasMultiplePortrait}
										>
											{#if activeProjectTab.mediaItems.length}
												{@const orderedBlocks = buildOrderedMediaBlocks(activeProjectTab.mediaItems)}
												<div class="project-tab-media">
													{#each orderedBlocks as block (block.key)}
														{#if block.kind === 'image'}
															{@const item = block.item}
															{@const imagePeekKey = `${activeProject.uid}-${activeProjectTabIndex}-${item.key}`}
															{@const isPeeking = peekImageKey === imagePeekKey}
															<figure
																class="project-tab-image peek-image-container"
																class:is-peeking={isPeeking}
																class:is-closing-peek={closingPeekImageKey === imagePeekKey}
																style={peekStyles[imagePeekKey]}
															>
																<button
																	type="button"
																	class="peek-image-trigger"
																	aria-expanded={isPeeking}
																	on:click|stopPropagation={(event) => togglePeekImage(imagePeekKey, event)}
																>
																	<img src={item.url} alt={item.alt} loading="lazy" />
																</button>
																{#if item.alt}<figcaption>{item.alt}</figcaption>{/if}
															</figure>
														{:else if block.kind === 'videos'}
															<div
																class="videos-split-wrapper"
																class:has-both={block.horizontal.length > 0 && block.portrait.length > 0}
															>
																{#if block.horizontal.length}
																	<div class="videos-column horizontal-column">
																		{#each block.horizontal as item (item.key)}
																			{@const videoEmbedUrl = getVideoEmbedUrl(item.url)}
																			{@const isCropped =
																				mediaState.hasMultipleHorizontal && item.key !== mediaState.activeHorizontalKey}

																			{#if isCropped && videoEmbedUrl}
																				<div class="project-tab-video cropped-video">
																					<iframe
																						src={videoEmbedUrl}
																						title={`${activeProjectTabLabels[activeProjectTabIndex]} ${item.key}`}
																						loading="lazy"
																						tabindex="-1"
																					></iframe>
																					<button
																						type="button"
																						class="cropped-video-overlay"
																						aria-label={isPortuguese ? `Destacar ${item.key}` : `Focus ${item.key}`}
																						on:click={() => (activeVideoKey = item.key)}
																					></button>
																				</div>
																			{:else if videoEmbedUrl}
																				<div class="project-tab-video main-video">
																					<iframe
																						src={videoEmbedUrl}
																						title={`${activeProjectTabLabels[activeProjectTabIndex]} ${item.key}`}
																						loading="lazy"
																						allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
																						allowfullscreen
																					></iframe>
																				</div>
																			{/if}
																		{/each}
																	</div>
																{/if}

																{#if block.portrait.length}
																	<div class="videos-column portrait-column">
																		{#each block.portrait as item (item.key)}
																			{@const isCropped =
																				mediaState.hasMultiplePortrait && item.key !== mediaState.activeVerticalKey}
																			{@const videoEmbedUrl = item.kind === 'video' ? getVideoEmbedUrl(item.url) : ''}
																			{@const tiktokMeta =
																				item.kind === 'tiktok' ? tiktokMetaById[item.video.videoId] : undefined}

																			{#if isCropped}
																				<div class="project-tab-video portrait-video cropped-video">
																					{#if item.kind === 'video' && videoEmbedUrl}
																						<iframe
																							src={videoEmbedUrl}
																							title={`${activeProjectTabLabels[activeProjectTabIndex]} ${item.key}`}
																							loading="lazy"
																							tabindex="-1"
																						></iframe>
																					{:else if item.kind === 'tiktok'}
																						<TikTokPlayer
																							videoId={item.video.videoId}
																							username={tiktokMeta?.username || item.video.username}
																							title={tiktokMeta?.title || item.video.title}
																							thumbnailUrl={tiktokMeta?.thumbnailUrl || item.video.thumbnailUrl}
																						/>
																					{/if}
																					<button
																						type="button"
																						class="cropped-video-overlay"
																						aria-label={isPortuguese ? `Destacar ${item.key}` : `Focus ${item.key}`}
																						on:click={() => (activePortraitKey = item.key)}
																					></button>
																				</div>
																			{:else}
																				<div class="project-tab-video portrait-video main-video">
																					{#if item.kind === 'video' && videoEmbedUrl}
																						<iframe
																							src={videoEmbedUrl}
																							title={`${activeProjectTabLabels[activeProjectTabIndex]} ${item.key}`}
																							loading="lazy"
																							allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
																							allowfullscreen
																						></iframe>
																					{:else if item.kind === 'tiktok'}
																						<TikTokPlayer
																							videoId={item.video.videoId}
																							username={tiktokMeta?.username || item.video.username}
																							title={tiktokMeta?.title || item.video.title}
																							thumbnailUrl={tiktokMeta?.thumbnailUrl || item.video.thumbnailUrl}
																						/>
																					{/if}
																				</div>
																			{/if}
																		{/each}
																	</div>
																{/if}
															</div>
														{/if}
													{/each}
												</div>
											{/if}
										{#if (activeProjectTab.content && isFilled.richText(activeProjectTab.content)) || activeProjectTab.tiktokVideos.some((video) => video.richText && isFilled.richText(video.richText))}
											<div class="project-tab-copy">
												{#if activeProjectTab.content && isFilled.richText(activeProjectTab.content)}
													<div class="project-tab-richtext prose prose-lg max-w-none">
														<PrismicRichText field={activeProjectTab.content} />
													</div>
												{/if}
												{#each activeProjectTab.tiktokVideos as video, videoIndex (`tiktok-copy-${video.videoId}-${videoIndex}`)}
													{#if video.richText && isFilled.richText(video.richText)}
														<div class="project-tab-richtext prose prose-lg max-w-none">
															<PrismicRichText field={video.richText} />
														</div>
													{/if}
												{/each}
											</div>
										{/if}

										<div class="project-tab-media-overflow"></div>
									</div>
								{/key}
									{#if activeProjectTab.slices.length}
										<div class="project-slices prose prose-lg max-w-none">
											<PortfolioProjectSlices slices={activeProjectTab.slices} {lang} />
										</div>
									{/if}

									{#if (!activeProjectTab.content || !isFilled.richText(activeProjectTab.content)) && !activeProjectTab.mediaItems.length && !activeProjectTab.slices.length}
										<p class="coming-soon">
											{isPortuguese
												? `Adicione conteúdo na aba "${activeProjectTabLabels[activeProjectTabIndex]}" deste projeto no Prismic.`
												: `Add content to this project's "${activeProjectTabLabels[activeProjectTabIndex]}" tab in Prismic.`}
										</p>
									{/if}
								{/if}
							</div>
						</div>
					{:else}
						<header class="project-detail-header">
							{#if activeItem.kind !== 'sample'}
								<p class="content-eyebrow">
									{variant === 'video-producer' ? 'VIDEO PRODUCER' : 'CUSTOMER SUCCESS'}
								</p>
							{/if}
							<h2>{itemLabels[activeItem.id]}</h2>
						</header>
						<p class="coming-soon">
							{isPortuguese
								? 'O conteúdo deste projeto será publicado em breve.'
								: 'Details for this portfolio item will be published soon.'}
						</p>
					{/if}
				</div>
			</section>

			<nav
				class="mobile-object-rail"
				aria-label={isPortuguese ? 'Outros objetos do portfólio' : 'Other portfolio objects'}
			>
				<div class="mobile-object-track">
					{#each otherItems as item (item.id)}
						<button
							class="mobile-object-button"
							type="button"
							aria-label={itemLabels[item.id]}
							on:mouseenter={(event) => {
								hoveredId = item.id;
								updateHoverLabelPosition(event);
							}}
							on:mousemove={updateHoverLabelPosition}
							on:mouseleave={() => {
								if (hoveredId === item.id) hoveredId = null;
							}}
							on:click={() => openItem(item)}
						>
							{itemLabels[item.id]}
						</button>
					{/each}
				</div>
			</nav>
		{/if}
	</div>
	{#if !activeItem}
		<p class="portfolio-instruction portfolio-instruction-desktop">
			{isPortuguese
				? 'Explore os objetos e escolha o que deseja ver.'
				: 'Explore the objects and choose what you would like to see.'}
		</p>
	{/if}
</section>


<style>
	:global(main:has(.portfolio-stage.focused)) {
		z-index: 20;
	}

	.portfolio-page {
		color: #f3efe8;
		overflow-x: clip;
	}

	/* === CABEÇALHO E INTRODUÇÃO === */
	.portfolio-heading {
		position: relative;
		z-index: 10;
		padding: clamp(1.5rem, 4vh, 3rem) 1rem 0;
		text-align: center;
	}

	.portfolio-heading.selection {
		padding: clamp(2rem, 5vh, 4rem) 1rem 1.25rem;
	}

	.portfolio-heading h1 {
		margin: 0;
		font-size: clamp(1.8rem, 4vw, 3rem);
		font-weight: 500;
		letter-spacing: 0em;
		line-height: 1;
	}

	.portfolio-heading h1 a {
		color: inherit;
		text-decoration: none;
	}

	.portfolio-heading h1 a:hover {
		color: #e8bd7a;
	}

	.portfolio-heading h1 a:focus-visible {
		border-radius: 0.2rem;
		outline: 2px solid #e8bd7a;
		outline-offset: 0.3rem;
	}

	.portfolio-heading p {
		margin: 0.75rem 0 0;
		color: #e8bd7a;
		font-size: clamp(1rem, 1.7vw, 1.3rem);
	}

	.portfolio-heading span {
		display: inline-block;
		margin-top: 0.7rem;
		color: #c4c0bc;
		font-size: 0.9rem;
	}

	.portfolio-resume {
		position: relative;
		z-index: 10;
		display: flex;
		justify-content: center;
		margin-top: 2rem;
	}

	.portfolio-instruction {
		margin: 1rem auto 1.5rem;
		color: #c4c0bc;
		font-size: 0.9rem;
		text-align: center;
	}

	.portfolio-instruction-desktop {
		display: block;
	}

	.portfolio-heading .portfolio-instruction-mobile {
		display: none;
	}

	.portfolio-intro {
		max-width: min(60rem, 90%);
		margin: 0.65rem auto 0;
		color: #e4e0dc;
		font-size: clamp(0.85rem, 1.05vw, 1rem);
		line-height: 1.55;
	}

	:global(.portfolio-intro > :first-child) {
		margin-top: 0;
	}

	:global(.portfolio-intro > :last-child) {
		margin-bottom: 0;
	}

	/* === PALCO 3D E NAVEGAÇÃO DOS OBJETOS === */
	.portfolio-stage {
		position: relative;
		z-index: 1;
		height: clamp(28rem, 58svh, 44rem);
		min-height: 28rem;
		margin-top: -4rem;
		overflow: hidden;
	}

	.portfolio-stage.is-open {
		margin-top: 0;
	}

	.portfolio-stage.focused {
		display: grid;
		height: auto;
		min-height: calc(100svh - 6rem);
		grid-template-columns: 9rem minmax(0, 1fr) 9rem;
		align-items: stretch;
		overflow: visible;
	}

	.portfolio-canvas {
		position: absolute;
		inset: 0;
		z-index: 3;
		width: 100%;
		height: 100%;
		touch-action: pan-y;
	}

	.portfolio-stage.focused .portfolio-canvas {
		position: sticky;
		top: 0.5rem;
		grid-column: 1 / -1;
		grid-row: 1;
		align-self: start;
		width: 100%;
		height: calc(100svh - 1rem);
	}

	.portfolio-stage.focused.inline-model .portfolio-canvas {
		z-index: 8;
		pointer-events: none;
	}

	.portfolio-stage.contact-focused .portfolio-canvas {
		z-index: 2;
		pointer-events: none;
	}

	.inline-model-back {
		position: absolute;
		z-index: 9;
		width: var(--inline-model-button-size, 6.5rem);
		height: var(--inline-model-button-size, 6.5rem);
		transform: translate(-50%, -50%);
		border: 0;
		background: transparent;
		cursor: pointer;
	}

	.inline-model-back:focus-visible {
		border-radius: 50%;
		outline: 2px solid #e8bd7a;
		outline-offset: -3px;
	}

	.desktop-object-targets {
		position: absolute;
		z-index: 10;
		inset: 0;
		pointer-events: none;
	}

	.desktop-object-target {
		position: absolute;
		width: var(--desktop-object-target-diameter);
		height: var(--desktop-object-target-diameter);
		transform: translate(-50%, -50%);
		border: 0;
		background: transparent;
		cursor: pointer;
		pointer-events: auto;
	}

	.desktop-object-target:focus-visible {
		border-radius: 50%;
		outline: 2px solid #e8bd7a;
		outline-offset: -3px;
	}

	.mobile-object-rail,
	.mobile-selected-object-row {
		display: none;
	}

	.object-labels {
		position: absolute;
		z-index: 4;
		inset: 0;
		pointer-events: none;
	}

	.object-label {
		position: absolute;
		top: var(--label-y);
		left: var(--main-x);
		width: min(16vw, 15rem);
		transform: translate(-50%, var(--label-shift));
		color: #e8bd7a;
		font-size: clamp(0.7rem, 0.85vw, 0.86rem);
		font-weight: 600;
		line-height: 1.2;
		text-align: center;
		text-shadow: 0 1px 5px rgba(2, 6, 23, 0.8);
	}

	.hover-label {
		position: absolute;
		z-index: 6;
		max-width: min(18rem, calc(100vw - 2rem));
		padding: 0.65rem 0.85rem;
		border: 1px solid rgba(226, 232, 240, 0.28);
		border-radius: 0.7rem;
		background: rgba(15, 23, 42, 0.94);
		box-shadow: 0 0.75rem 2rem rgba(2, 6, 23, 0.35);
		color: #e8bd7a;
		font-size: clamp(0.9rem, 1.4vw, 1.1rem);
		font-weight: 600;
		line-height: 1.3;
		pointer-events: none;
	}

	.scene-status {
		position: absolute;
		z-index: 3;
		top: 50%;
		left: 50%;
		margin: 0;
		transform: translate(-50%, -50%);
		color: #e8bd7a;
	}

	.scene-status.error {
		color: #f0a68d;
	}

	.object-rail {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
	}

	.rail-item,
	.back-button {
		border: 1px solid rgba(226, 232, 240, 0.16);
		border-radius: 0.55rem;
		background: rgba(15, 23, 42, 0.72);
		color: #e2e8f0;
		cursor: pointer;
		font: inherit;
		text-align: left;
		transition:
			background-color 160ms ease,
			color 160ms ease,
			border-color 160ms ease;
	}

	.rail-item {
		min-height: 3.2rem;
		margin-left: 6.5rem;
		padding: 0.55rem 0.65rem;
		font-size: 0.78rem;
		line-height: 1.25;
	}

	.rail-item:hover,
	.back-button:hover {
		border-color: rgba(232, 189, 122, 0.65);
		background: rgba(30, 41, 59, 0.94);
		color: #f3c981;
	}

	.back-button {
		align-self: flex-start;
		padding: 0.55rem 0.7rem;
		font-size: 0.78rem;
		font-weight: 600;
	}

	/* === JANELA DE CONTEÚDO E CONTATO === */
	.content-window {
		position: absolute;
		z-index: 4;
		inset: 1rem 1rem 1rem 9rem;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid rgba(226, 232, 240, 0.24);
		border-radius: 1rem;
		background: rgba(248, 250, 252, 0.96);
		box-shadow: 0 1.5rem 5rem rgba(2, 6, 23, 0.35);
		color: #0f172a;
		backdrop-filter: blur(14px);
	}

	.content-window:has(.peek-image-container.is-peeking) {
		z-index: 30;
	}

	.portfolio-stage.focused:not(.contact-focused) .content-window {
		position: relative;
		inset: auto;
		grid-column: 2;
		grid-row: 1;
		align-self: start;
		min-height: 0;
		height: max-content;
		margin: 0.5rem 0.75rem;
		overflow: visible;
	}

	.content-window-body {
		overflow: visible;
		padding: clamp(1.1rem, 3vw, 2.5rem);
	}

	.portfolio-stage.focused .content-window.contact-window {
		position: absolute;
		z-index: auto;
		inset: 0;
		transform: translateY(var(--desktop-contact-panel-offset-y, 0px));
		grid-column: 1 / -1;
		grid-row: 1;
		display: grid;
		width: min(52rem, calc(100% - 18rem));
		min-height: 0;
		height: max-content;
		grid-template-columns: minmax(12rem, 0.8fr) minmax(0, 1.2fr);
		align-items: center;
		margin: auto;
		overflow: visible;
		border: 0;
		border-radius: 1rem;
		background: transparent;
		box-shadow: none;
		backdrop-filter: none;
	}

	.portfolio-stage.focused .content-window.contact-window::before {
		position: absolute;
		z-index: 1;
		inset: 0;
		border: 1px solid rgba(226, 232, 240, 0.24);
		border-radius: 1rem;
		background: rgba(248, 250, 252, 0.96);
		box-shadow: 0 1.5rem 5rem rgba(2, 6, 23, 0.35);
		backdrop-filter: blur(14px);
		transform-origin: center;
		animation: contact-card-enter 360ms ease-out 100ms both;
		content: '';
		pointer-events: none;
	}

	.content-window-body.contact-content {
		display: flex;
		min-height: calc(100svh - 2rem);
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.portfolio-stage.focused .content-window-body.contact-content {
		position: relative;
		z-index: 3;
		grid-column: 2;
		min-height: 0;
		padding: clamp(1.25rem, 2.4vw, 2rem);
		animation: contact-content-enter 320ms ease-out 140ms both;
	}

	.content-eyebrow {
		margin: 0 0 0.5rem;
		color: #8a5e28;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0em;
		text-transform: uppercase;
	}

	.content-window-body h2 {
		margin: 0 0 1rem;
		color: #0f172a;
		font-size: clamp(1.7rem, 3vw, 2.6rem);
		font-weight: 600;
		letter-spacing: 0em;
		line-height: 1.1;
	}

	.content-window-body > p:not(.content-eyebrow),
	.coming-soon {
		color: #475569;
		font-size: 1.03rem;
		line-height: 1.65;
	}

	.contact-email {
		margin: 0.8rem 0 1rem;
		color: #334155;
		font-size: clamp(1.15rem, 2.5vw, 1.6rem);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.email-link,
	.contact-socials a {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		color: #1e3a8a;
		font-weight: 700;
		text-decoration: none;
	}

	.email-link {
		padding: 0.75rem 1rem;
		border-radius: 0.55rem;
		background: #fde68a;
	}

	.contact-socials {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 1.2rem;
		margin-top: 1.5rem;
	}

	.contact-content .content-eyebrow {
		font-size: 0.94rem;
	}

	.contact-content h2 {
		font-size: clamp(2.2rem, 3.9vw, 3.4rem);
	}

	.contact-content .contact-email {
		font-size: clamp(1.5rem, 3.25vw, 2.1rem);
	}

	.contact-content .email-link,
	.contact-content .contact-socials a {
		font-size: 1.3rem;
	}

	.contact-content .email-link {
		padding: 0.975rem 1.3rem;
	}

	.contact-content .contact-socials {
		gap: 1.56rem;
		margin-top: 1.95rem;
	}

	.contact-content .contact-socials a {
		padding: 0.65rem 0.8rem;
		border-radius: 0.5rem;
		background: #e2e8f0;
	}

	.contact-socials a:hover,
	.email-link:hover {
		color: #92400e;
	}

	/* === HUB DE PROJETOS E ABAS === */
	.project-detail-header {
		margin: 0 0 1.6rem;
		text-align: center;
	}

	.project-detail-header h2 {
		max-width: min(72rem, 100%);
		margin: 0 auto 1.4rem;
	}

	.project-hub-subtitle {
		margin: 0.6rem 0 0;
		color: #475569;
		font-size: clamp(0.95rem, 1.5vw, 1.15rem);
		line-height: 1.5;
	}

	.project-hub-content {
		min-width: 0;
		color: #334155;
	}

	.project-hub-layout,
	.project-tab-layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
	}

	.project-hub-layout.with-copy:not(.with-media),
	.project-tab-layout.with-copy:not(.with-media) {
	display: block;
	}
	.project-hub-media,
	.project-tab-media {
	display: flex;
	min-width: 0;
	flex-direction: column;
	align-items: flex-start;
	gap: 1rem;
	}
	.project-hub-layout.with-media:not(.with-copy) .project-hub-media,
	.project-tab-layout.with-media:not(.with-copy) .project-tab-media {
	width: 100%;
	max-width: none;
	margin-left: 0;
	margin-right: auto;
	align-items: flex-start;
	}

	.project-hub-image {
	width: 100%;
	margin: 0;
	}
	.project-hub-image img {
	display: block;
	width: 100%;
	max-height: 16rem;
	border-radius: 0.7rem;
	object-fit: cover;
	}
	.project-tabs {
	display: flex;
	justify-content: center;
	gap: 0.45rem;
	border-bottom: 1px solid #d5dbe5;
	padding-bottom: 0.55rem;
	}
	.project-tab {
	flex: 0 0 auto;
	border: 1px solid transparent;
	background: transparent;
	color: #475569;
	cursor: pointer;
	white-space: nowrap;
	}
	.project-tab:hover:not(.active) {
	background: #e2e8f0;
	color: #0f172a;
	}
	.project-tab.active {
	border-color: #fde047;
	background: #fde047;
	color: #0f172a;
	}
	.project-tab:focus-visible {
	outline: 2px solid #b7791f;
	outline-offset: 2px;
	}
	.project-tab-panel {
	color: #334155;
	}
	.project-list {
	display: grid;
	gap: 0.75rem;
	margin-top: 1.5rem;
	}
	.project-card {
	display: grid;
	grid-template-columns: minmax(4rem, 8rem) 1fr auto;
	align-items: center;
	gap: 1rem;
	padding: 0.75rem;
	border: 1px solid #e2e8f0;
	border-radius: 0.7rem;
	background: #fff;
	color: #0f172a;
	cursor: pointer;
	text-align: left;
	transition:
	border-color 160ms ease,
	transform 160ms ease;
	}
	.project-card:hover {
	transform: translateY(-2px);
	border-color: #d6a64c;
	}
	.project-card img {
	width: 100%;
	aspect-ratio: 16 / 10;
	border-radius: 0.4rem;
	object-fit: cover;
	}
	.project-card strong,
	.project-card small {
	display: block;
	}
	.project-card small {
	margin-top: 0.35rem;
	color: #64748b;
	line-height: 1.4;
	}
	.project-slices {
	margin-top: 1.5rem;
	color: #334155;
	}
	.project-slices :global(iframe) {
	max-width: 100%;
	border-radius: 0.7rem;
	}
	/* === MÍDIAS, VÍDEOS, IMAGENS E ZOOM (PEEK) === */
	.project-tab-richtext {
	min-width: 0;
	color: #334155;
	}
	.project-tab-image {
	width: 100%;
	margin: 0;
	}
	.project-tab-image img {
	display: block;
	width: 100%;
	height: auto;
	max-height: 20rem;
	border-radius: 0.7rem;
	object-fit: contain;
	}
	.project-tab-image figcaption {
	margin-top: 0.45rem;
	color: #64748b;
	font-size: 0.85rem;
	text-align: center;
	}
	.project-tab-layout.with-copy .project-tab-media .project-tab-image {
	width: 100%;
	max-width: none;
	margin: 0;
	}
	.project-tab-layout:not(.with-copy) .project-tab-media:has(.project-tab-image) {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-start;
	align-items: flex-start;
	gap: 1rem;
	width: 100%;
	}
	.project-tab-layout:not(.with-copy) .project-tab-media .project-tab-image,
	.project-tab-layout:not(.with-copy) .project-tab-media .peek-image-trigger {
	width: fit-content;
	max-width: 100%;
	}
	.project-tab-layout:not(.with-copy) .project-tab-media .project-tab-image img {
	width: auto;
	max-width: 100%;
	max-height: 20rem;
	}
	.project-tab-image,
	.project-tab-image .peek-image-trigger {
		overflow: visible;
	}

	.project-tab-image img {
		border-radius: 0.75rem;
	}

	.peek-image-container {
		position: relative;
		z-index: 1;
	}
	.peek-image-trigger {
	display: block;
	width: fit-content;
	max-width: 100%;
	margin-inline: auto;
	padding: 0;
	border: 0;
	border-radius: 0.7rem;
	background: transparent;
	cursor: zoom-in;
	transform: scale(1);
	transform-origin: var(--peek-origin, top left);
	transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
	will-change: transform;
	}
	.project-tab-image .peek-image-trigger {
	width: 100%;
	margin-inline: 0;
	}
	.peek-image-trigger img {
	box-shadow: 0 0 0 rgba(2, 6, 23, 0);
	transition: box-shadow 320ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.peek-image-trigger:focus-visible {
	outline: 2px solid #b7791f;
	outline-offset: 3px;
	}
	.peek-image-container.is-closing-peek {
		z-index: 40;
	}

	.peek-image-container.is-peeking {
		z-index: 50;
	}
	.peek-image-container.is-peeking .peek-image-trigger {
	cursor: zoom-out;
	}
	.peek-image-container.is-peeking .peek-image-trigger img {
	box-shadow:
	0 1.4rem 3.2rem rgba(2, 6, 23, 0.28),
	0 0.35rem 1rem rgba(2, 6, 23, 0.14);
	}
	/* === VÍDEOS HORIZONTAIS E VERTICAIS === */
	.videos-split-wrapper {
	display: flex;
	flex-direction: column;
	justify-content: flex-start;
	gap: 0.75rem;
	width: 100%;
	}
	.videos-column {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	min-width: 0;
	}
	.project-tab-video,
	.project-tab-video.portrait-video {
	overflow: hidden;
	width: 100%;
	max-width: none;
	margin: 0;
	border-radius: 0.7rem;
	background: #0f172a;
	aspect-ratio: 16 / 9;
	}
	.project-tab-video.portrait-video {
	position: relative;
	height: 35.5rem;
	flex: 0 0 auto;
	align-self: flex-end;
	aspect-ratio: 9 / 16;
	}
	.project-tab-video iframe,
	.project-tab-video.portrait-video iframe {
	position: absolute;
	inset: 0;
	display: block;
	width: 100%;
	height: 100%;
	border: 0;
	}
	.project-tab-video:not(.portrait-video) {
	position: relative;
	}
	.project-tab-video.cropped-video {
	position: relative;
	height: 4.5rem;
	aspect-ratio: auto;
	cursor: pointer;
	border: 1px solid rgba(255, 255, 255, 0.15);
	transition:
	transform 180ms ease,
	border-color 180ms ease,
	box-shadow 180ms ease;
	}
	.project-tab-video.cropped-video:hover {
	transform: translateY(-2px);
	border-color: #e8bd7a;
	box-shadow: 0 0.4rem 1rem rgba(2, 6, 23, 0.25);
	}
	.project-tab-video.cropped-video iframe {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: auto;
	aspect-ratio: 16 / 9;
	pointer-events: none;
	}
	.project-tab-video.portrait-video.cropped-video {
	height: 3.5rem;
	min-height: 3.5rem;
	aspect-ratio: auto;
	width: 100%;
	}
	.project-tab-video.portrait-video.cropped-video iframe {
	aspect-ratio: 9 / 16;
	}
	.cropped-video-overlay {
	position: absolute;
	inset: 0;
	z-index: 2;
	width: 100%;
	height: 100%;
	border: 0;
	background: linear-gradient(to bottom, transparent 40%, rgba(15, 23, 42, 0.35) 100%);
	cursor: pointer;
	}
	.cropped-video-overlay:focus-visible {
	outline: 2px solid #e8bd7a;
	outline-offset: -2px;
	}
	.videos-split-wrapper:not(.has-both) .portrait-column {
	width: 100%;
	max-width: 20rem;
	margin-left: 0;
	margin-right: auto;
	}

	.videos-split-wrapper:not(.has-both) .portrait-column .project-tab-video.portrait-video.main-video {
	width: 100%;
	aspect-ratio: 9 / 16;
	height: auto;
	}
	.videos-split-wrapper:not(.has-both) .portrait-column:not(:has(.cropped-video)) {
	max-width: 100%;
	width: 100%;
	margin-left: 0;
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
	gap: 0.85rem;
	}
	.videos-split-wrapper:not(.has-both)
	.portrait-column:not(:has(.cropped-video))
	.project-tab-video.portrait-video.main-video {
	width: 100%;
	aspect-ratio: 9 / 16;
	height: auto;
	}
	/* === OVERFLOW DE MÍDIAS ABAIXO DO TEXTO === */
	.project-tab-media-overflow {
		clear: both;
		display: flex;
		flex-direction: column;
		justify-content: flex-start;
		align-items: flex-start;
		gap: 0.85rem;
		width: 100%;
		margin-left: 0;
		margin-right: auto;
		padding-top: 1rem;
	}

	.project-tab-media-overflow:empty {
		display: none;
	}

	.project-tab-media-overflow > * {
		margin-left: 0;
		margin-right: 0;
	}

	.project-tab-media-overflow .project-tab-video {
		width: 100%;
		max-width: 32rem;
		margin-left: 0;
		margin-right: auto;
	}

	.project-tab-media-overflow .project-tab-video.portrait-video {
		width: 100%;
		max-width: 20rem;
		height: auto;
		aspect-ratio: 9 / 16;
		margin-left: 0;
		margin-right: auto;
	}

	.project-tab-media .project-tab-video.cropped-video,
	.project-tab-media-overflow .project-tab-video.cropped-video {
		width: 100%;
		max-width: 32rem;
	}
	/* === DESKTOP (>= 700px / >= 768px) === */
	@media (min-width: 700px) {
	.portfolio-intro {
	font-size: clamp(1.02rem, 1.26vw, 1.2rem);
	text-align: justify;
	}
	.project-hub-layout.with-copy.with-media,
	.project-tab-layout.with-copy.with-media {
	display: flow-root;
	}
	.project-tab-layout.with-copy {
	align-items: flex-start;
	}
	.project-tab-layout.with-copy .project-tab-copy {
	flex: 1 1 0%;
	width: auto;
	max-width: none;
	min-width: 0;
	height: fit-content;
	padding-right: 2.5rem;
	}
	.project-tab-layout.with-copy .project-tab-richtext {
	width: 100%;
	max-width: none;
	}
	.project-tab-layout.with-copy .project-tab-richtext > :last-child,
	.project-tab-layout.with-copy .project-tab-richtext ul:last-child > li:last-child {
	margin-bottom: 0;
	padding-bottom: 0;
	}
	.project-hub-layout.with-copy.with-media .project-hub-media,
	.project-tab-layout.with-copy.with-media .project-tab-media {
	float: right;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 0.85rem;
	width: min(42.5%, 32rem);
	margin: 0 0 1.25rem 1.5rem;
	}
	.project-tab-layout.with-copy.with-media .project-tab-media:not(:has(.videos-split-wrapper)) {
	flex: 0 1 auto;
	width: auto;
	max-width: min(44%, 34rem);
	margin-left: 2.5rem;
	}
	.project-tab-layout.with-copy.with-media
	.project-tab-media:not(:has(.videos-split-wrapper))
	.project-tab-image,
	.project-tab-layout.with-copy.with-media
	.project-tab-media:not(:has(.videos-split-wrapper))
	.peek-image-trigger,
	.project-tab-layout.with-copy.with-media
	.project-tab-media:not(:has(.videos-split-wrapper))
	img {
	width: auto;
	max-width: 100%;
	}
	.project-tab-layout.with-copy.with-media .project-tab-media:has(.videos-split-wrapper) {
	flex: 0 0 auto;
	width: min(44%, 34rem);
	margin-left: 2.5rem;
	}
	.project-tab-layout.with-copy.with-media
		.project-tab-media:has(.videos-split-wrapper:not(.has-both)):has(.portrait-video:only-child) {
		width: min(26%, 17.5rem);
	}
	.project-tab-layout.with-copy.with-media.with-side-by-side-videos .project-tab-media {
	width: min(56%, 46rem);
	}
	.project-tab-layout.with-copy.with-media.has-portrait-grid .project-tab-media {
	width: min(64%, 54rem);
	}
	.videos-split-wrapper.has-both {
	display: flex;
	flex-direction: row;
	flex-wrap: nowrap;
	align-items: stretch;
	justify-content: flex-start;
	margin: 0;
	}
	.videos-split-wrapper.has-both .horizontal-column {
	flex: 1 1 0%;
	min-width: 0;
	margin: 0;
	}
	.videos-split-wrapper.has-both .portrait-column {
	flex: 0 0 28%;
	max-width: 14.5rem;
	margin: 0;
	}
	.videos-split-wrapper.has-both .portrait-column .project-tab-video.portrait-video.main-video {
	flex: 1 1 0;
	min-height: 0;
	height: auto;
	width: 100%;
	aspect-ratio: auto;
	}
		.project-tab-layout .project-tab-media-overflow {
		display: flex;
		flex-direction: row;
		flex-wrap: nowrap;
		align-items: flex-start;
		justify-content: flex-start;
		gap: 1rem;
		width: 100%;
		max-width: none;
		margin-left: 0;
	}

	.project-tab-layout .project-tab-media-overflow > * {
		margin-left: 0;
		margin-right: 0;
	}

	.project-tab-media-overflow .project-tab-image,
	.project-tab-media-overflow .project-tab-image.peek-image-container {
		flex: 0 0 auto;
		display: block;
		width: max-content;
		height: auto;
		min-height: 0;
		max-height: none;
		margin: 0;
	}
		.project-tab-media-overflow .project-tab-image figcaption {
		width: 0;
		min-width: 100%;
	}


	.project-tab-media-overflow .project-tab-image .peek-image-trigger {
		display: block;
		width: auto;
		height: 15.5rem;
		max-height: 15.5rem;
		padding: 0;
		margin: 0;
	}

	.project-tab-media-overflow .project-tab-image img {
		display: block;
		width: 100%;
		height: 100%;
		max-height: 15.5rem;
		object-fit: contain;
	}

	.project-tab-media-overflow .videos-split-wrapper {
		flex: 0 1 28rem;
		width: 28rem;
		min-width: 0;
		max-width: 32rem;
		margin: 0;
	}


	}

	@media (min-width: 768px) {
	.peek-image-container.is-peeking .peek-image-trigger {
	transform: scale(var(--peek-scale, 2));
	}
	}
	/* === MOBILE (< 700px / <= 767px) === */
	@media (max-width: 699px) {
	.portfolio-stage {
	--mobile-safe-bottom: env(safe-area-inset-bottom, 0px);
	}
	.portfolio-stage:not(.focused) {
	min-height: 35rem;
	}
	.portfolio-heading {
	padding-top: 2rem;
	}
	.portfolio-heading .portfolio-instruction-mobile {
	display: inline-block;
	margin: 0.7rem auto 0;
	}
	.portfolio-instruction-desktop {
	display: none;
	}
	.portfolio-heading h1 {
	font-size: clamp(1.6rem, 7vw, 2.4rem);
	}
	.project-hub-layout.with-copy.with-media,
	.project-tab-layout.with-copy.with-media {
	display: flex;
	flex-direction: column;
	}
	.project-hub-layout.with-copy.with-media .project-hub-media,
	.project-tab-layout.with-copy.with-media .project-tab-media {
	float: none;
	width: 100%;
	margin: 0 auto;
	}
	.project-tab-video.portrait-video {
	width: min(100%, 20rem);
	}
	.project-hub-layout.with-copy.with-media .project-hub-content,
	.project-tab-layout.with-copy.with-media .project-tab-richtext {
	order: -1;
	}
	.portfolio-stage.focused {
	display: flex;
	min-height: 0;
	flex-direction: column;
	padding-bottom: calc(
	var(--mobile-object-navigation-height) + env(safe-area-inset-bottom, 0px)
	);
	}
	.portfolio-stage.focused .portfolio-canvas {
	position: fixed;
	z-index: 0;
	inset: 0 auto auto 0;
	width: 100vw;
	height: 100svh;
	}
	.portfolio-stage.focused.inline-model .portfolio-canvas {
	z-index: 8;
	pointer-events: none;
	}
	.portfolio-stage.contact-focused .portfolio-canvas {
	z-index: 2;
	}
	.object-labels {
	position: absolute;
	z-index: 1;
	inset: 0;
	display: block;
	pointer-events: none;
	animation: mobile-label-entrance 280ms ease-out 1s both;
	}
	.object-label {
	position: absolute;
	top: calc(var(--main-y-mobile) + 3.75rem);
	left: var(--main-x-mobile);
	width: min(45%, 11rem);
	transform: translateX(-50%);
	color: #e8bd7a;
	font-size: 0.72rem;
	font-weight: 600;
	line-height: 1.2;
	text-align: center;
	text-shadow: 0 1px 5px rgba(2, 6, 23, 0.8);
	}
	.hover-label,
	.desktop-object-targets {
	display: none;
	}
	.mobile-selected-object-row {
	position: relative;
	z-index: 3;
	display: block;
	flex: 0 0 var(--mobile-selected-object-height);
	width: 100%;
	height: var(--mobile-selected-object-height);
	pointer-events: none;
	}
	.portfolio-stage.contact-focused .mobile-selected-object-row {
	flex-basis: var(--mobile-contact-object-height);
	height: var(--mobile-contact-object-height);
	}
	.mobile-object-rail {
	position: fixed;
	z-index: 6;
	right: 0;
	bottom: 0;
	left: 0;
	display: block;
	width: 100vw;
	height: calc(var(--mobile-object-navigation-height) + env(safe-area-inset-bottom, 0px));
	padding-bottom: env(safe-area-inset-bottom, 0px);
	overflow: hidden;
	border-top: 1px solid rgba(226, 232, 240, 0.18);
	background: rgba(15, 23, 42, 0.06);
	}
	.mobile-object-track {
	display: grid;
	width: 100%;
	height: var(--mobile-object-navigation-height);
	grid-template-columns: repeat(4, minmax(0, 1fr));
	}
	.mobile-object-button {
	display: flex;
	width: 100%;
	height: 100%;
	align-items: flex-end;
	justify-content: center;
	padding: 0;
	border: 0;
	background: transparent;
	color: transparent;
	cursor: pointer;
	touch-action: manipulation;
	}
	.mobile-object-button:focus-visible {
	outline: 2px solid #e8bd7a;
	outline-offset: -0.3rem;
	}
	.portfolio-stage.focused .content-window {
	position: relative;
	inset: auto;
	z-index: 4;
	flex: 0 0 auto;
	width: calc(100% - 1rem);
	min-height: calc(100svh - 14rem);
	height: auto;
	margin: 0.5rem auto;
	grid-column: auto;
	grid-row: auto;
	border-radius: 0.75rem;
	}
	.portfolio-stage.focused:not(.contact-focused) .content-window {
	min-height: 0;
	height: max-content;
	}
	.portfolio-stage.focused.inline-model .content-window {
	z-index: auto;
	overflow: visible;
	border-color: transparent;
	background: transparent;
	box-shadow: none;
	backdrop-filter: none;
	}
	.portfolio-stage.focused.inline-model .content-window::before {
	position: absolute;
	z-index: 4;
	inset: 0;
	border: 1px solid rgba(226, 232, 240, 0.24);
	border-radius: 0.75rem;
	background: rgba(248, 250, 252, 0.96);
	box-shadow: 0 1.5rem 5rem rgba(2, 6, 23, 0.35);
	content: '';
	pointer-events: none;
	}
	.portfolio-stage.focused.inline-model .content-window-body {
	position: relative;
	z-index: 6;
	pointer-events: none;
	}
	.portfolio-stage.focused.inline-model
	.content-window-body
	:is(button, a, [role='tab'], iframe, video) {
	pointer-events: auto;
	}
	.portfolio-stage.focused.inline-model .project-detail-header.mobile-model-anchor {
	text-align: left;
	}
	.portfolio-stage.focused.inline-model .project-detail-header.mobile-model-anchor h2 {
	max-width: 100%;
	margin: 0 0 0.75rem;
	font-size: clamp(1.1rem, 4.7vw, 1.6rem);
	text-align: left;
	}
	.portfolio-stage.focused.inline-model .project-detail-header.mobile-model-anchor .project-tabs {
	justify-content: flex-start;
	top: 2rem;
	}
	.portfolio-stage.focused.inline-model .project-tabs .project-tab {
	padding: 0.45rem;
	font-size: 0.75rem;
	}
	.content-window-body {
	padding: 1rem;
	}
	.project-detail-header h2 {
	font-size: clamp(1.4rem, 7vw, 2rem);
	}
	.project-tabs {
	justify-content: flex-start;
	overflow-x: auto;
	}
	.project-card {
	grid-template-columns: 4rem 1fr auto;
	gap: 0.65rem;
	padding: 0.55rem;
	}
	.portfolio-stage.focused .content-window.contact-window {
	position: relative;
	inset: auto;
	z-index: auto;
	transform: none;
	flex: 0 0 auto;
	width: calc(100% - 1rem);
	min-height: 0;
	height: auto;
	grid-template-columns: minmax(0, 1fr);
	margin: 0.5rem auto;
	padding-bottom: 0;
	border-radius: 0.75rem;
	}
	.portfolio-stage.focused .content-window.contact-window::before {
	border-radius: 0.75rem;
	}
	.portfolio-stage.focused .content-window-body.contact-content {
	grid-column: auto;
	display: flex;
	width: 100%;
	flex-direction: column;
	align-items: center;
	padding: 0.75rem;
	text-align: center;
	}
	.portfolio-stage.focused .content-window-body.contact-content h2 {
	font-size: clamp(1.8rem, 8vw, 2.2rem);
	}
	.portfolio-stage.focused .content-window-body.contact-content .contact-email {
	font-size: clamp(1rem, 4vw, 1.35rem);
	}
	.portfolio-stage.focused .content-window-body.contact-content .email-link,
	.portfolio-stage.focused .content-window-body.contact-content .contact-socials a {
	font-size: 0.95rem;
	}
	.portfolio-stage.focused .content-window-body.contact-content .contact-socials {
	gap: 0.5rem;
	margin-top: 1rem;
	}
	}
	@media (max-width: 767px) {
	.peek-image-container.is-peeking {
	width: calc(100% + 2rem);
	max-width: none;
	margin-inline: -1rem;
	}
	.peek-image-container.is-peeking .peek-image-trigger,
	.peek-image-container.is-peeking .peek-image-trigger img {
	width: 100%;
	border-radius: 0;
	max-height: none;
	}
	}
	/* === ANIMAÇÕES E ACESSIBILIDADE === */
	@keyframes contact-card-enter {
	from {
	opacity: 0;
	transform: scale(0.98);
	}
	to {
	opacity: 1;
	transform: scale(1);
	}
	}
	@keyframes contact-content-enter {
	from {
	opacity: 0;
	transform: translateY(0.4rem);
	}
	to {
	opacity: 1;
	transform: translateY(0);
	}
	}
	@keyframes mobile-label-entrance {
	from {
	opacity: 0;
	}
	to {
	opacity: 1;
	}
	}
	@media (prefers-reduced-motion: reduce) {
	.portfolio-stage.focused .content-window.contact-window::before,
	.portfolio-stage.focused .content-window-body.contact-content,
	.object-labels {
	animation: none;
	}
	.peek-image-trigger,
	.peek-image-trigger img {
	transition: none;
	}
}
</style>
