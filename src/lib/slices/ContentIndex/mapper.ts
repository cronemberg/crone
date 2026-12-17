import type { Client, Content, SliceMapper } from '@prismicio/client';
import { isCustomerSuccessPortfolioEntry } from '$lib/portfolio-content';

type Context = any; 

const mapper: SliceMapper<
    Content.ContentIndexSlice,
    { 
        slice: Content.ContentIndexSlice; 
        items: (Content.LportfolioDocument | Content.ProjectsDocument)[] 
    },
    Context
> = async ({ slice, context }) => {
    const lang = context?.lang || context?.context?.lang || 'en-us';
    const client = context?.client || context?.context?.client;
    const portfolioVariant = context?.portfolioVariant || context?.context?.portfolioVariant;

    const rawType = (slice.primary.content_type || '').toLowerCase();
    const type = rawType.includes('project') ? 'projects' : 'lportfolio';

    if (!client) {
        throw new Error('ContentIndex mapping requires a Prismic client in its context.');
    }

    let items = await client.getAllByType(type, { lang });

    if (items.length === 0 && lang !== 'en-us') {
        items = await client.getAllByType(type, { lang: 'en-us' });
    }

    if (portfolioVariant === 'customer-success' || portfolioVariant === 'video-producer') {
        items = items.filter((item: Content.LportfolioDocument | Content.ProjectsDocument) => {
            const isCustomerSuccess = isCustomerSuccessPortfolioEntry({
                uid: item.uid,
                title: typeof item.data.title === 'string' ? item.data.title : '',
                tags: item.tags || []
            });
            return portfolioVariant === 'customer-success' ? isCustomerSuccess : !isCustomerSuccess;
        });
    }

    return {
        slice,
        items: items as (Content.LportfolioDocument | Content.ProjectsDocument)[]
    };
};

export default mapper;