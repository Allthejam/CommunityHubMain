import type { Metadata } from 'next';
import Link from 'next/link';
import { Headphones, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  PublicAudioPlayer,
  type PublicAudioTrackData,
} from '@/components/listen/public-audio-player';

export const dynamic = 'force-dynamic';

const PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-293583498-5253a';

async function fetchAudioTrackRest(id: string): Promise<PublicAudioTrackData | null> {
  if (!id) return null;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/audioTours/${encodeURIComponent(
      id
    )}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    const f = json?.fields || {};

    const title = f?.title?.stringValue || 'Community Hub Audio Overview';
    const text =
      f?.text?.stringValue ||
      'Listen to this official My Community Hub audio overview covering hyperlocal UK digital town squares, 0% data harvesting, and our 70% Community Leader revenue share.';
    const audioUrl = f?.audioUrl?.stringValue || '';
    const targetRole = f?.targetRole?.stringValue || 'all';
    const sourceType = f?.sourceType?.stringValue || 'upload';
    const voice = f?.voice?.stringValue || '';
    const durationLabel = f?.durationLabel?.stringValue || '';

    return {
      id,
      title,
      text,
      audioUrl,
      targetRole,
      sourceType,
      voice,
      durationLabel,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const track = await fetchAudioTrackRest(id);
  const title = track
    ? `${track.title} | My Community Hub Audio Overview`
    : 'Audio Overview | My Community Hub';
  const description = track?.text
    ? track.text.slice(0, 220)
    : 'Listen to our official My Community Hub audio briefing and discover how UK towns connect with 100% free registration and 0% data harvesting.';
  const canonicalUrl = `https://www.my-community-hub.co.uk/listen/${encodeURIComponent(id)}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: 'My Community Hub',
      locale: 'en_GB',
      type: 'music.song',
      images: [
        {
          url: 'https://www.my-community-hub.co.uk/images/about/hero.jpg',
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['https://www.my-community-hub.co.uk/images/about/hero.jpg'],
    },
  };
}

export default async function PublicListenPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ community?: string; hub?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([
    params,
    searchParams ? searchParams : Promise.resolve({} as { community?: string; hub?: string }),
  ]);

  const track = await fetchAudioTrackRest(id);
  const communityId = sp?.community || sp?.hub || null;

  if (!track || !track.audioUrl) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center space-y-5">
        <div className="h-16 w-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400">
          <Headphones className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-black">Audio Briefing Not Found</h1>
        <p className="text-sm text-slate-400 max-w-md">
          This audio overview may have been moved or is still being uploaded. Explore the full
          My Community Hub showcase below.
        </p>
        <div className="flex items-center gap-3">
          <Link href="/showcase">
            <Button className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black gap-1.5">
              Explore Platform Showcase <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/why-not">
            <Button variant="outline" className="border-slate-700 bg-slate-900 text-white">
              Founder Podcast
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return <PublicAudioPlayer track={track} communityId={communityId} />;
}
