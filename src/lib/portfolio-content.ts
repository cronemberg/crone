import type { RichTextField } from '@prismicio/client';

export type PortfolioHubContent = {
	eyebrow: string;
	title: string;
	subtitle: string;
	contactLabel: string;
	content: RichTextField | null;
	image: { url: string; alt: string } | null;
	videoUrl: string;
};
