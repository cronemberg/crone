<script lang="ts">
	import { asLink } from '@prismicio/client';
	import type { PageData } from './$types';
	import FloatingPortfolio from '$lib/components/FloatingPortfolio.svelte';

	export let data: PageData;

	$: emailUrl =
		[
			asLink(data.settings.data.cta_link),
			...data.settings.data.nav_item.map(({ link }) => asLink(link))
		].find((url): url is string => Boolean(url && url.toLowerCase().startsWith('mailto:'))) || '';
</script>

<FloatingPortfolio
	variant="customer-success"
	lang={data.lang}
	name={data.name}
	role={data.role}
	projects={data.projects}
	portfolioProjects={data.portfolioProjects}
	portfolioHub={data.portfolioHub}
	settings={data.settings}
	resumeLink={data.resumeLink}
	resumeLabel={data.resumeLabel}
	{emailUrl}
/>
