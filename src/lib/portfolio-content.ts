import type { Content, LinkField, RichTextField } from '@prismicio/client';

export type PortfolioSlice =
	| Content.LportfolioDocument['data']['slices'][number]
	| Content.PageDocument['data']['slices'][number]
	| {
			__mapped: true;
			id: string;
			slice_type: 'content_index';
			slice: Content.ContentIndexSlice;
			items: (Content.LportfolioDocument | Content.ProjectsDocument)[];
	  };

export type PortfolioTabSlices = {
	outcome: PortfolioSlice[];
	context: PortfolioSlice[];
	process: PortfolioSlice[];
};

export type PortfolioHubProjectCard = {
	id: string;
	uid: string;
	summary: string;
};

export function isCustomerSuccessPortfolioEntry(entry: {
	uid: string;
	title: string;
	tags: readonly string[];
}): boolean {
	return /customer[- ]?success|customer[- ]?support|customer experience|onboard|retention|client success|cs[- ]?sample|sample[- ]?0?[1-3]|rocket|compass|ticket/i.test(
		`${entry.uid} ${entry.title} ${entry.tags.join(' ')}`
	);
}

export type PortfolioHubContent = {
	eyebrow: string;
	title: string;
	subtitle: string;
	selectionIntro: RichTextField | null;
	resumeButtonLabel: string;
	resumeFile: LinkField | null;
	contactLabel: string;
	content: RichTextField | null;
	image: { url: string; alt: string } | null;
	videoUrl: string;
	slices: PortfolioSlice[];
	projectCards: PortfolioHubProjectCard[];
	useCustomProjectList: boolean;
};
