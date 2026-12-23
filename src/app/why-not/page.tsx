import type { Metadata } from 'next';
import { WhyNotPodcastHub } from '@/components/why-not-podcast-hub';
import { MASTER_QA_ITEMS } from '@/lib/why-not-podcast-data';

export const metadata: Metadata = {
  title: 'Why Not Use Community Hub? | Founder Podcast & Public Platform Q&A',
  description:
    'Listen to our 2-host founder interview "Why Not Use Community Hub?" and explore the complete public Q&A covering free resident accounts, 70% local community give-back, connected community networks, GPS travel prompts, and our 0% commission mobile till.',
  alternates: {
    canonical: 'https://my-community-hub.co.uk/why-not',
  },
  openGraph: {
    title: 'Why Not Use Community Hub? | Founder Interview & Complete Platform Q&A',
    description:
      'A candid devil’s-advocate audio interview & searchable Q&A explaining how My Community Hub connects UK towns, independent shops, and Community Councils with zero algorithms and a 70% local revenue share.',
    url: 'https://my-community-hub.co.uk/why-not',
    type: 'article',
  },
};

export default function WhyNotPublicPage() {
  const faqStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: MASTER_QA_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
      />
      <WhyNotPodcastHub />
    </>
  );
}
