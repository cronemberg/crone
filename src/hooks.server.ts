import type { Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
    const lang = event.cookies.get('lang') === 'pt-br' ? 'pt-br' : 'en-us';
    event.locals.lang = lang;

    return await resolve(event);
};