import { NextRequest, NextResponse } from 'next/server';

const PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-293583498-5253a';

type MediaSourceType =
  | 'gallery'
  | 'vault'
  | 'community'
  | 'business-banner'
  | 'business-logo'
  | 'partner';

interface ChunkItem {
  index: number;
  data: string;
}

async function fetchDocFieldsRest(
  collectionName: string,
  docId: string
): Promise<Record<string, any> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${collectionName}/${encodeURIComponent(
    docId
  )}`;
  const res = await fetch(url, { next: { revalidate: 300 } });
  if (!res.ok) return null;
  const json = await res.json();
  return json?.fields || null;
}

async function loadChunkedBinaryRest(
  collectionName: string,
  docId: string,
  fallbackMime = 'image/jpeg'
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${collectionName}/${encodeURIComponent(
    docId
  )}/chunks?pageSize=100`;
  const res = await fetch(url, { next: { revalidate: 300 } });
  if (!res.ok) return null;
  const json = await res.json();
  const docs = Array.isArray(json?.documents) ? json.documents : [];
  if (docs.length === 0) return null;

  const chunks: ChunkItem[] = [];
  for (const d of docs) {
    const cf = d?.fields || {};
    const idx =
      cf?.index?.integerValue !== undefined
        ? Number(cf.index.integerValue)
        : Number(String(d?.name || '').split('/').pop() || 0);
    const data = cf?.data?.stringValue || '';
    if (data) {
      chunks.push({ index: Number.isFinite(idx) ? idx : 0, data });
    }
  }
  if (chunks.length === 0) return null;

  chunks.sort((a, b) => a.index - b.index);
  return {
    buffer: Buffer.concat(chunks.map((c) => Buffer.from(c.data, 'base64'))),
    contentType: fallbackMime,
  };
}

function decodeDataUri(raw: string): { buffer: Buffer; contentType: string } | null {
  const m = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!m) return null;
  return {
    contentType: m[1] === 'image/jpg' ? 'image/jpeg' : m[1],
    buffer: Buffer.from(m[2], 'base64'),
  };
}

async function proxyRemoteImageBytes(
  remoteUrl: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const res = await fetch(remoteUrl, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || 'image/jpeg';
    if (!ct.startsWith('image/')) return null;
    const ab = await res.arrayBuffer();
    return {
      buffer: Buffer.from(ab),
      contentType: ct,
    };
  } catch {
    return null;
  }
}

/**
 * Googlebot-Image & Bingbot crawlable public image endpoint:
 * `/media/[source]/[docId]/[slug].jpg`
 *
 * Converts inline Firestore `data:image/...` strings, chunked infographics/comics,
 * and remote storage assets into real, cacheable, domain-attributed image files on
 * `my-community-hub.co.uk` with `X-Robots-Tag: index, all`.
 */
export async function GET(
  request: NextRequest,
  context: {
    params: Promise<{ source: string; docId: string; slug: string }>;
  }
) {
  try {
    const { source, docId } = await context.params;
    if (!source || !docId) {
      return new NextResponse('Missing parameters', { status: 400 });
    }

    const src = source as MediaSourceType;
    let rawImageCandidate = '';
    let fallbackMime = 'image/jpeg';

    if (src === 'gallery') {
      const fields = await fetchDocFieldsRest('platform_marketing_gallery', docId);
      if (!fields || fields?.isSearchIndexed?.booleanValue === false) {
        return new NextResponse('Not found', { status: 404 });
      }
      rawImageCandidate =
        fields?.url?.stringValue ||
        fields?.imageUrl?.stringValue ||
        fields?.dataUrl?.stringValue ||
        '';
    } else if (src === 'vault') {
      const fields = await fetchDocFieldsRest('platform_media_hub', docId);
      if (!fields) {
        return new NextResponse('Not found', { status: 404 });
      }
      fallbackMime =
        fields?.fileMimeType?.stringValue ||
        fields?.audioMimeType?.stringValue ||
        'image/jpeg';
      rawImageCandidate =
        fields?.inlineDataUri?.stringValue ||
        fields?.thumbnailUrl?.stringValue ||
        fields?.assetUrl?.stringValue ||
        '';

      // If stored in Firestore chunks (`platform_media_hub/{docId}/chunks`), assemble directly!
      if (
        !rawImageCandidate ||
        rawImageCandidate.includes('/api/audio-stream/')
      ) {
        const chunked = await loadChunkedBinaryRest(
          'platform_media_hub',
          docId,
          fallbackMime.startsWith('image/') ? fallbackMime : 'image/jpeg'
        );
        if (chunked) {
          return new NextResponse(new Uint8Array(chunked.buffer), {
            status: 200,
            headers: {
              'Content-Type': chunked.contentType,
              'Content-Length': String(chunked.buffer.length),
              'Cache-Control':
                'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
              'X-Robots-Tag': 'index, all',
            },
          });
        }
      }
    } else if (src === 'community') {
      const prof = await fetchDocFieldsRest('community_profiles', docId);
      rawImageCandidate =
        prof?.bannerImage?.stringValue ||
        prof?.heroImage?.stringValue ||
        prof?.imageUrl?.stringValue ||
        prof?.aboutImage?.stringValue ||
        '';
      if (!rawImageCandidate) {
        const comm = await fetchDocFieldsRest('communities', docId);
        rawImageCandidate =
          comm?.bannerImage?.stringValue ||
          comm?.imageUrl?.stringValue ||
          comm?.heroImage?.stringValue ||
          '';
      }
    } else if (src === 'business-banner' || src === 'business-logo') {
      const biz = await fetchDocFieldsRest('businesses', docId);
      if (!biz) {
        return new NextResponse('Business not found', { status: 404 });
      }
      rawImageCandidate =
        src === 'business-logo'
          ? biz?.logoImage?.stringValue || biz?.bannerImage?.stringValue || ''
          : biz?.bannerImage?.stringValue || biz?.logoImage?.stringValue || '';
    } else if (src === 'partner') {
      const adv = await fetchDocFieldsRest('adverts', docId);
      rawImageCandidate =
        adv?.imageUrl?.stringValue || adv?.image?.stringValue || '';
    } else {
      return new NextResponse('Unsupported media source', { status: 400 });
    }

    if (!rawImageCandidate) {
      return new NextResponse('Image not found', { status: 404 });
    }

    // 1. Inline data:image/... base64 -> return binary image directly!
    if (rawImageCandidate.startsWith('data:image/')) {
      const decoded = decodeDataUri(rawImageCandidate);
      if (!decoded) {
        return new NextResponse('Invalid image data', { status: 415 });
      }
      return new NextResponse(new Uint8Array(decoded.buffer), {
        status: 200,
        headers: {
          'Content-Type': decoded.contentType,
          'Content-Length': String(decoded.buffer.length),
          'Cache-Control':
            'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
          'X-Robots-Tag': 'index, all',
        },
      });
    }

    // 2. Local static path (`/images/...` or `/marketing/...`)
    if (rawImageCandidate.startsWith('/')) {
      return NextResponse.redirect(
        new URL(rawImageCandidate, request.nextUrl.origin),
        302
      );
    }

    // 3. Remote HTTPS image -> proxy binary bytes so Google Images credits `my-community-hub.co.uk` directly!
    if (
      rawImageCandidate.startsWith('https://') ||
      rawImageCandidate.startsWith('http://')
    ) {
      const proxied = await proxyRemoteImageBytes(rawImageCandidate);
      if (proxied) {
        return new NextResponse(new Uint8Array(proxied.buffer), {
          status: 200,
          headers: {
            'Content-Type': proxied.contentType,
            'Content-Length': String(proxied.buffer.length),
            'Cache-Control':
              'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
            'X-Robots-Tag': 'index, all',
          },
        });
      }
      return NextResponse.redirect(rawImageCandidate, 302);
    }

    return new NextResponse('Unrecognized image format', { status: 415 });
  } catch (err) {
    console.error('[/media SEO image route] Error:', err);
    return new NextResponse('Internal server error', { status: 500 });
  }
}
