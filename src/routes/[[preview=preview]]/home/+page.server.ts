import { asText, mapSliceZone } from '@prismicio/client';
import { createClient } from '$lib/prismicio';
import { mappers } from '$lib/slices/mappers';

export async function load({ fetch, cookies }: any) {
    const client = createClient({ fetch, cookies });
    const lang = cookies.get('lang') === 'pt-br' ? 'pt-br' : 'en-us';

    try {
        const page = await client.getByUID('page', 'crone', { lang });
        const slices = await mapSliceZone(page.data.slices, mappers as any, {
            client,
            lang
        });

        return {
            page,
            slices,
            title: asText(page.data.title) || 'Crone',
            lang
        };
    } catch (error) {
        console.error(`Erro ao carregar o portfólio em ${lang}; usando inglês.`, error);

        const page = await client.getByUID('page', 'crone', { lang: 'en-us' });
        const slices = await mapSliceZone(page.data.slices, mappers as any, {
            client,
            lang
        });

        return {
            page,
            slices,
            title: asText(page.data.title) || 'Crone',
            lang
        };
    }
}
