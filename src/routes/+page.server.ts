import { asText, isFilled, type RichTextField } from '@prismicio/client';
import { createClient } from '$lib/prismicio';
import type { PortfolioHubContent } from '$lib/portfolio-content';

type BiographyPrimary = {
	description: Parameters<typeof asText>[0];
	button_file?: Parameters<typeof isFilled.link>[0];
	button_label_2?: string | null;
};

type EducationEntry = {
	title?: string | null;
	time_period?: string | null;
	institution?: string | null;
	description?: Parameters<typeof asText>[0];
};

type ExperiencePrimary = {
	heading?: string | null;
	item: unknown[];
};

type RichTextPrimary = {
	content: Parameters<typeof asText>[0];
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isBiographyPrimary(value: unknown): value is BiographyPrimary {
	return isRecord(value) && 'description' in value;
}

function isExperiencePrimary(value: unknown): value is ExperiencePrimary {
	return isRecord(value) && 'heading' in value && Array.isArray(value.item);
}

function isEducationEntry(value: unknown): value is EducationEntry {
	return isRecord(value) && ('title' in value || 'institution' in value || 'time_period' in value);
}

function isRichTextPrimary(value: unknown): value is RichTextPrimary {
	return isRecord(value) && 'content' in value;
}

function isRichTextField(value: unknown): value is RichTextField {
	return (
		Array.isArray(value) && value.every((node) => isRecord(node) && typeof node.type === 'string')
	);
}

function getPortfolioHubContent(documents: unknown[], uid: string): PortfolioHubContent | null {
	const document = documents.find((candidate) => isRecord(candidate) && candidate.uid === uid);
	if (!isRecord(document) || !isRecord(document.data)) return null;

	const data = document.data;
	const image =
		isRecord(data.image) && typeof data.image.url === 'string'
			? {
					url: data.image.url,
					alt: typeof data.image.alt === 'string' ? data.image.alt : ''
				}
			: null;
	const videoUrl =
		isRecord(data.video_url) && typeof data.video_url.url === 'string' ? data.video_url.url : '';

	return {
		eyebrow: typeof data.eyebrow === 'string' ? data.eyebrow : '',
		title: typeof data.title === 'string' ? data.title : '',
		subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
		contactLabel: typeof data.contact_label === 'string' ? data.contact_label : '',
		content: isRichTextField(data.content) ? data.content : null,
		image,
		videoUrl
	};
}

export async function load({ fetch, cookies, url }) {
	const requestedLang = cookies.get('lang') === 'pt-br' ? 'pt-br' : 'en-us';
	if (url.pathname === '/') {
		return {
			title: 'João Lucas Cronemberger — Portfolio',
			lang: requestedLang,
			name: '',
			role: '',
			aboutParagraphs: [],
			summary: 'Choose a portfolio: Video Producer or Customer Success.',
			education: [],
			tools: [],
			experiences: [],
			projects: [],
			portfolioHub: null,
			resumeUrl: '/home',
			resumeLabel: requestedLang === 'pt-br' ? 'Ver currículo' : 'View résumé',
			meta_title: 'João Lucas Cronemberger — Portfolio',
			meta_description: 'Video Producer and Customer Success portfolios.'
		};
	}

	const client = createClient({ fetch, cookies });
	const isCustomerSuccess = url.pathname === '/customer-success';

	async function getPage(uid: string) {
		try {
			return await client.getByUID('page', uid, { lang: requestedLang });
		} catch (error) {
			if (requestedLang === 'en-us') throw error;
			console.error(`Erro ao carregar "${uid}" em ${requestedLang}; usando inglês.`, error);
			return client.getByUID('page', uid, { lang: 'en-us' });
		}
	}

	const profilePage = await getPage('about-me');
	const portfolioHubUid = isCustomerSuccess ? 'customer-success' : 'video-producer';
	let portfolioHubDocuments: unknown[] = await client.getAllByType('portfolio_hub' as never, {
		lang: requestedLang
	});
	let portfolioHub = getPortfolioHubContent(portfolioHubDocuments, portfolioHubUid);
	if (!portfolioHub && requestedLang !== 'en-us') {
		portfolioHubDocuments = await client.getAllByType('portfolio_hub' as never, {
			lang: 'en-us'
		});
		portfolioHub = getPortfolioHubContent(portfolioHubDocuments, portfolioHubUid);
		if (portfolioHub) {
			console.warn(`Sem página portfolio_hub em ${requestedLang}; usando a versão em inglês.`);
		}
	}
	if (!portfolioHub) {
		console.warn(
			`Sem página portfolio_hub publicada para "${portfolioHubUid}"; usando os títulos padrão.`
		);
	}

	let portfolioItems = await client.getAllByType('lportfolio', { lang: requestedLang });
	if (portfolioItems.length === 0 && requestedLang !== 'en-us') {
		console.warn(`Sem projetos publicados em ${requestedLang}; usando os projetos em inglês.`);
		portfolioItems = await client.getAllByType('lportfolio', { lang: 'en-us' });
	}

	const biographySlice = profilePage.data.slices.find((slice) => slice.slice_type === 'biography');
	const biography =
		biographySlice && isBiographyPrimary(biographySlice.primary)
			? biographySlice.primary
			: undefined;
	const biographyText = (biography ? asText(biography.description, '\n\n') : '') || '';
	let aboutParagraphs = biographyText.split(/\n{2,}/).filter(Boolean);
	if (isCustomerSuccess) {
		aboutParagraphs = [
			requestedLang === 'pt-br'
				? 'Este espaço apresenta o portfólio de Customer Success. Estudos de caso e experiências específicas serão adicionados em breve.'
				: 'This space introduces the Customer Success portfolio. Relevant case studies and experience will be added soon.'
		];
	}
	const nameMatch = biographyText.match(/(?:I am|Sou)\s+([^,]+)/i);
	const name = nameMatch?.[1]?.trim() || 'João Lucas Cronemberger';

	const education = profilePage.data.slices
		.flatMap((slice) => {
			if (slice.slice_type !== 'experience' || !isExperiencePrimary(slice.primary)) return [];
			if (!/education|educa|formação/i.test(slice.primary.heading || '')) return [];
			return slice.primary.item.filter(isEducationEntry);
		})
		.filter((item) => item.title && !/certificates|certificados/i.test(item.title))
		.map((item) => ({
			title: item.title,
			period: item.time_period,
			institution: item.institution
		}));

	const tools = profilePage.data.slices
		.flatMap((slice) => (slice.slice_type === 'tech_list' ? slice.primary.item : []))
		.map((item) => item.tech_name)
		.filter((tool): tool is string => Boolean(tool));

	const allExperiences = profilePage.data.slices
		.flatMap((slice) => {
			if (slice.slice_type !== 'experience' || !isExperiencePrimary(slice.primary)) return [];
			const heading = slice.primary.heading?.trim() || 'Experience';
			if (/education|educa|formação/i.test(heading)) return [];
			return slice.primary.item.filter(isEducationEntry).map((item) => ({
				category: heading,
				title: item.title,
				period: item.time_period,
				institution: item.institution,
				description:
					item.description && isFilled.richText(item.description)
						? asText(item.description, '\n\n').trim()
						: ''
			}));
		})
		.filter((item) => item.title || item.institution || item.description);
	const experiences = isCustomerSuccess
		? allExperiences.filter((item) =>
				/customer[- ]?success|customer experience|onboard|retention|support|client success|cs[- ]?sample/i.test(
					`${item.category} ${item.title || ''} ${item.institution || ''} ${item.description}`
				)
			)
		: allExperiences;

	let resumeUrl = '/home';
	let resumeLabel = requestedLang === 'pt-br' ? 'Ver currículo' : 'View résumé';

	if (
		biography &&
		'button_file' in biography &&
		isFilled.link(biography.button_file) &&
		biography.button_file.url
	) {
		resumeUrl = biography.button_file.url;
		resumeLabel = biography.button_label_2 || resumeLabel;
	}

	const projects = portfolioItems
		.sort((first, second) => Number(first.data.position || 0) - Number(second.data.position || 0))
		.map((project) => {
			const descriptionSlice = project.data.slices.find(
				(slice) => slice.slice_type === 'rich_text'
			);
			const description =
				descriptionSlice && isRichTextPrimary(descriptionSlice.primary)
					? asText(descriptionSlice.primary.content, '\n\n').trim()
					: '';
			const summary = description
				.split(/\n{2,}/)
				.map((paragraph) => paragraph.trim())
				.filter(Boolean)
				.slice(0, 2)
				.join(' ');

			return {
				uid: project.uid,
				title: project.data.title || project.uid,
				date: project.data.date,
				tags: project.tags || [],
				summary,
				description,
				image: project.data.hover_image?.url || '',
				tabs: project.data.project_tabs ?? [],
				slices: project.data.slices
			};
		});

	const role = isCustomerSuccess
		? requestedLang === 'pt-br'
			? 'Suporte ao Cliente e Enablement'
			: 'Customer Support & Enablement | Bilingual'
		: requestedLang === 'pt-br'
			? 'Estrategista de Conteúdo para YouTube | Produtor de Vídeo'
			: 'YouTube Content Strategist | Video Producer';
	const selectedProjects = isCustomerSuccess
		? projects.filter((project) =>
				/customer[- ]?success|customer[- ]?support|customer experience|onboard|retention|client success|cs[- ]?sample|sample[- ]?0?[1-3]|rocket|compass|ticket/i.test(
					`${project.uid} ${project.title} ${project.tags.join(' ')}`
				)
			)
		: projects;
	const summary = aboutParagraphs[0] || '';

	return {
		title: `${name} — ${role}`,
		lang: requestedLang,
		name,
		role,
		aboutParagraphs,
		summary,
		education,
		tools,
		experiences,
		projects: selectedProjects,
		portfolioHub,
		resumeUrl,
		resumeLabel,
		meta_description: summary,
		meta_title: `${name} — ${role}`
	};
}
