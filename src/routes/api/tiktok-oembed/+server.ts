import type { RequestHandler } from './$types';

const TIKTOK_ORIGIN = ['https://www', 'tiktok', 'com'].join('.');

const BROWSER_HEADERS = {
	'User-Agent':
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
	Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
	'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7'
};

function decodeEscapedUrl(raw: string): string {
	return raw
		.replace(/\\u002F/gi, '/')
		.replace(/\\u0026/gi, '&')
		.replace(/\\\//g, '/')
		.replace(/&amp;/g, '&');
}

function extractCoverFromHtml(html: string): { coverUrl: string; title: string } {
	const ogImageMatch =
		html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
		html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);

	const jsonCoverMatch =
		html.match(/"originCover"\s*:\s*"([^"]+)"/i) ??
		html.match(/"cover"\s*:\s*"([^"]+)"/i) ??
		html.match(/"dynamicCover"\s*:\s*"([^"]+)"/i);

	const ogTitleMatch =
		html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
		html.match(/<title>([^<]+)<\/title>/i);

	const rawCover = ogImageMatch?.[1] ?? jsonCoverMatch?.[1] ?? '';
	return {
		coverUrl: rawCover ? decodeEscapedUrl(rawCover) : '',
		title: ogTitleMatch?.[1]?.trim() ?? ''
	};
}

export const GET: RequestHandler = async ({ url, fetch }) => {
	// MODO 1: Proxy da imagem da CDN do TikTok (evita bloqueio 403 / hotlink)
	const imageUrl = url.searchParams.get('image');
	if (imageUrl) {
		try {
			const parsed = new URL(imageUrl);
			const isAllowedHost =
				parsed.hostname.endsWith('tiktokcdn.com') ||
				parsed.hostname.endsWith('tiktokcdn-us.com') ||
				parsed.hostname.endsWith('tiktokv.com') ||
				parsed.hostname.endsWith('muscdn.com') ||
				parsed.hostname.endsWith('ibytedtos.com') ||
				parsed.hostname.endsWith('byteoversea.com');

			if (!isAllowedHost) {
				return new Response('Invalid image host', { status: 400 });
			}

			const imgRes = await fetch(parsed.toString(), {
				headers: {
					'User-Agent': BROWSER_HEADERS['User-Agent'],
					Referer: `${TIKTOK_ORIGIN}/`
				}
			});

			if (!imgRes.ok) {
				return new Response('Failed to fetch cover image', { status: imgRes.status });
			}

			const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
			const buffer = await imgRes.arrayBuffer();

			return new Response(buffer, {
				headers: {
					'Content-Type': contentType,
					'Cache-Control': 'public, max-age=86400'
				}
			});
		} catch {
			return new Response('Image proxy error', { status: 500 });
		}
	}

	// MODO 2: Busca metadados e URL da capa do vídeo
	const videoUrl = url.searchParams.get('url');
	if (!videoUrl) {
		return Response.json({ error: 'Missing url parameter' }, { status: 400 });
	}

	try {
		let canonicalUrl = videoUrl;

		if (/\/\/(vm|vt)\.tiktok\.com/i.test(videoUrl)) {
			const redirectRes = await fetch(videoUrl, {
				headers: BROWSER_HEADERS,
				redirect: 'follow'
			});
			if (redirectRes.url) {
				canonicalUrl = redirectRes.url.split('?')[0];
			}
		}

		let rawThumbnail = '';
		let title = '';
		let authorUniqueId = '';
		let authorName = '';

		// Tentativa A: oEmbed oficial do TikTok
		const oembedUrl = `${TIKTOK_ORIGIN}/oembed?url=${encodeURIComponent(canonicalUrl)}`;
		const oembedRes = await fetch(oembedUrl, { headers: BROWSER_HEADERS });

		if (oembedRes.ok) {
			const data = await oembedRes.json();
			rawThumbnail = data.thumbnail_url ?? '';
			title = data.title ?? '';
			authorUniqueId = data.author_unique_id ?? '';
			authorName = data.author_name ?? '';
		}

		// Tentativa B (fallback): extrai og:image / cover direto da página do vídeo
		if (!rawThumbnail) {
			const pageRes = await fetch(canonicalUrl, { headers: BROWSER_HEADERS });
			if (pageRes.ok) {
				const html = await pageRes.text();
				const extracted = extractCoverFromHtml(html);
				rawThumbnail = extracted.coverUrl;
				if (!title) title = extracted.title;
			}
		}

		const proxiedThumbnail = rawThumbnail
			? `/api/tiktok-oembed?image=${encodeURIComponent(rawThumbnail)}`
			: '';

		return Response.json(
			{
				thumbnail_url: proxiedThumbnail,
				title,
				author_unique_id: authorUniqueId,
				author_name: authorName
			},
			{
				headers: {
					'Cache-Control': 'public, max-age=3600'
				}
			}
		);
	} catch {
		return Response.json({ error: 'Failed to resolve TikTok thumbnail' }, { status: 500 });
	}
};
