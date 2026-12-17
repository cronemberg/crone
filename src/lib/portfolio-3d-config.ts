export type PortfolioVariant = 'video-producer' | 'customer-success';
export type PanelKind = 'contact' | 'projects' | 'project' | 'sample';
export type RotationAxis = 'x' | 'y' | 'z';
export type RotationDegrees = Record<RotationAxis, number>;

export type SceneItem = {
	id: string;
	model: string | null;
	kind: PanelKind;
	titleEn: string;
	titlePt: string;
	aliases?: string[];
	targetSize?: number;
	startingRotation?: RotationDegrees;
};

export type GatewayChoice = PortfolioVariant | 'crown';

export type GatewayDestinationConfig = {
	choice: PortfolioVariant;
	model: string;
	href: string;
	targetSize: number;
	startingRotation: RotationDegrees;
	layout: {
		desktopSide: number;
		mobileSide: number;
		baseY: number;
		desktopScale: number;
		mobileScale: number;
	};
};

export const PORTFOLIO_3D_PRESETS = {
	camera: {
		distance: 12,
		fieldOfView: 42
	},
	layout: {
		mobileBreakpoint: 700,
		selectedObjectRowHeight: 144,
		contactObjectRowHeight: 184,
		objectNavigationHeight: 88,
		inlineObjectDiameter: 104,
		inlineSelectedObjectDiameter: 64,
		desktopRailTargetDiameter: 72,
		desktopObjectVerticalOffset: 0,
		desktopContactPanelOffsetY: -200
	},
	interaction: {
		dragRotationX: 0.008,
		dragRotationY: 0.01,
		hoverScale: 1.05,
		selectionBrightness: 0.8
	},
	scale: {
		overview: 1.17,
		selected: 0.65,
		rail: 0.45,
		presentation: 1.3,
		content: 0.85,
		mobileFocused: 0.8,
		inlineFocused: 0.7,
		inlineTabsFocused: 0.6,
		contactSelected: 1.9
	},
	motion: {
		overviewVerticalBob: 0.13,
		focusedVerticalBob: 0.065,
		overviewRotationY: 0.0015,
		focusedRollDegrees: 10,
		tabObjectVerticalBob: 0.018,
		tabObjectRotationSpeed: 0.3,
		tabObjectYawDegrees: 4,
		contactRotationY: 0.25
	}
} as const;

export const GATEWAY_SCENE_PRESET = {
	camera: {
		fieldOfView: 42,
		position: { x: 0, y: 0.2, z: 10 },
		mobileAspect: 0.8
	},
	interaction: {
		mouseDragThreshold: 4,
		touchDragThreshold: 12
	},
	motion: {
		destinationBobAmplitude: 0.16,
		destinationBobSpeed: 1.05,
		destinationBobPhase: 1.8,
		hoverLift: 0.28,
		hoverScale: 1.05,
		destinationRotationY: 0.0018,
		destinationRotationZ: 0.035,
		crownBobScale: 0.5,
		crownRotationAmplitudeDegrees: 25,
		crownRotationSpeed: 0.16,
		dragRotationX: 0.008,
		dragRotationY: 0.01
	}
} as const;

export const GATEWAY_DESTINATIONS: GatewayDestinationConfig[] = [
	{
		choice: 'video-producer',
		model: '/models/Wheel.glb',
		href: '/video-producer',
		targetSize: 2.45,
		startingRotation: { x: 90, y: 0, z: 0 },
		layout: {
			desktopSide: 2.45,
			mobileSide: 0.75,
			baseY: 0.15,
			desktopScale: 1,
			mobileScale: 0.684
		}
	},
	{
		choice: 'customer-success',
		model: '/models/Othermodels/lifebuoy.glb',
		href: '/customer-success',
		targetSize: 2.5,
		startingRotation: { x: 90, y: 0, z: 0 },
		layout: {
			desktopSide: 2.45,
			mobileSide: 0.75,
			baseY: -0.05,
			desktopScale: 1,
			mobileScale: 0.684
		}
	}
];

export const GATEWAY_CROWN = {
	choice: 'crown' as const,
	model: '/models/Crown.glb',
	normalizedSize: 0.65,
	startingRotation: { x: 111, y: 0, z: 0 },
	layout: {
		desktop: { x: 0, y: 3.55, z: -0.5, scale: 0.72 },
		mobile: { x: -1.55, y: 3.8, z: -0.5, scale: 0.72 }
	}
};

const commonItems: SceneItem[] = [
	{
		id: 'projects',
		model: '/models/Othermodels/pencil.glb',
		kind: 'projects',
		titleEn: 'More projects',
		titlePt: 'Mais projetos',
		targetSize: 1.8
	},
	{
		id: 'contact',
		model: '/models/Othermodels/cute_mug_-_free_3d_model.glb',
		kind: 'contact',
		titleEn: 'Contact me',
		titlePt: 'Entre em contato',
		targetSize: 1.65,
		startingRotation: { x: 17, y: 314, z: 0 }
	}
];

const videoProducerItems: SceneItem[] = [
	{
		id: 'yt-strategic-production',
		model: '/models/Movie.glb',
		kind: 'project',
		titleEn: 'Yt Strategic Production',
		titlePt: 'Produção Estratégica para YouTube',
		aliases: ['yt-strategic-production'],
		targetSize: 1.8
	},
	{
		id: 'indie-game-launch',
		model: '/models/Othermodels/Ion.glb',
		kind: 'project',
		titleEn: 'Building the marketing Foundation for an Indie Game Launch',
		titlePt: 'Construindo a base de marketing para o lançamento de um jogo indie',
		aliases: ['required-games', 'building-the-marketing-foundation-for-an-indie-game-launch'],
		targetSize: 1.9,
		startingRotation: { x: 20, y: 13, z: 343 }
	},
	{
		id: 'short-form-growth-engine',
		model: '/models/Cartola.glb',
		kind: 'project',
		titleEn: 'Short-Form Growth Engine',
		titlePt: 'Motor de crescimento com vídeos curtos',
		aliases: ['viral-tiktok', 'short-form-growth-engine', 'short-fporm-growth-engine'],
		targetSize: 1.8
	}
];

const customerSuccessItems: SceneItem[] = [
	{
		id: 'customer-rocket',
		model: '/models/Othermodels/low_poly_rocket_ship.glb',
		kind: 'sample',
		titleEn: 'Sample 1',
		titlePt: 'Amostra de Customer Success 01',
		aliases: [
			'customer-success-sample-01',
			'customer-success-sample-1',
			'sample-01',
			'sample-1',
			'cs-sample-01',
			'cs-sample-1',
			'customer-success-rocket',
			'cs-sample-rocket',
			'rocket'
		],
		targetSize: 1.8
	},
	{
		id: 'customer-compass',
		model: '/models/Othermodels/compassDONE.glb',
		kind: 'sample',
		titleEn: 'Sample 2',
		titlePt: 'Amostra de Customer Success 02',
		aliases: [
			'customer-success-sample-02',
			'customer-success-sample-2',
			'sample-02',
			'sample-2',
			'cs-sample-02',
			'cs-sample-2',
			'customer-success-compass',
			'cs-sample-compass',
			'compass'
		],
		targetSize: 1.8,
		startingRotation: { x: 181, y: 0, z: 180 }
	},
	{
		id: 'customer-ticket',
		model: '/models/TicketB.glb',
		kind: 'sample',
		titleEn: 'Sample 3',
		titlePt: 'Amostra de Customer Success 03',
		aliases: [
			'customer-success-sample-03',
			'customer-success-sample-3',
			'sample-03',
			'sample-3',
			'cs-sample-03',
			'cs-sample-3',
			'customer-success-ticket',
			'cs-sample-ticket',
			'ticket'
		],
		targetSize: 1.8
	}
];

export function getPortfolioSceneItems(variant: PortfolioVariant): SceneItem[] {
	const portfolioItems = variant === 'video-producer' ? videoProducerItems : customerSuccessItems;
	return [...portfolioItems, ...commonItems];
}
