import { NextRequest, NextResponse } from 'next/server';

const PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-293583498-5253a';

/**
 * Serves `announcements/{id}.image` over clean public HTTPS (`image/jpeg`, `image/png`, etc.)
 * via Firestore REST API so Outlook, Gmail, and Apple Mail render announcement banner images
 * reliably inside both immediate and scheduled midnight broadcast emails.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const resolved = await context.params;
    const docId = (resolved.id || '').replace(/\.(jpg|jpeg|png|webp|gif)$/i, '');
    if (!docId) {
      return new NextResponse('Missing announcement ID', { status: 400 });
    }

    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/announcements/${encodeURIComponent(
      docId
    )}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      return new NextResponse('Announcement not found', { status: 404 });
    }

    const json = await res.json();
    const rawImg: string = json?.fields?.image?.stringValue || '';
    if (!rawImg) {
      return new NextResponse('No image attached', { status: 404 });
    }

    if (rawImg.startsWith('http://') || rawImg.startsWith('https://')) {
      return NextResponse.redirect(rawImg, 302);
    }

    const match = rawImg.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
    if (!match) {
      return new NextResponse('Unsupported image encoding', { status: 415 });
    }

    const contentType = match[1];
    const buffer = Buffer.from(match[2], 'base64');

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (err) {
    console.error('[announcement-image] Error serving announcement image:', err);
    return new NextResponse('Internal server error', { status: 500 });
  }
}
