export type PodcastSpeaker = 'HOST' | 'FOUNDER';

export type PodcastTurn = {
  id: string;
  speaker: PodcastSpeaker;
  text: string;
};

export type PodcastChapterCta = {
  label: string;
  href: string;
};

export type PodcastChapter = {
  id: string;
  number: number;
  shortTitle: string;
  title: string;
  subtitle: string;
  audienceBadge: string;
  estimatedDuration: string;
  accentColor: 'emerald' | 'teal' | 'sky' | 'amber' | 'purple' | 'indigo' | 'rose';
  ctas: PodcastChapterCta[];
  turns: PodcastTurn[];
};

export type QaCategoryKey =
  | 'all'
  | 'residents'
  | 'travel-networks'
  | 'businesses'
  | 'leaders'
  | 'regional-enterprise'
  | 'privacy-tech';

export type QaCategoryMeta = {
  key: QaCategoryKey;
  label: string;
  description: string;
};

export type MasterQaItem = {
  id: string;
  category: Exclude<QaCategoryKey, 'all'>;
  question: string;
  answer: string;
  highlights?: string[];
  ctaLabel?: string;
  ctaHref?: string;
};

export const PODCAST_EPISODE_META = {
  seriesTitle: 'Inside My Community Hub — Founder Q&A Audio Feature',
  episodeTitle: '"Why Not Use Community Hub?"',
  subtitle:
    'A candid devil’s-advocate interview breaking down how our 6-tier civic network, 70% local revenue share, connected community groups, and algorithm-free high street actually work.',
  estimatedRuntime: '15–18 min full listen (or jump to your chapter)',
  hostPersona:
    'Sharp, curious, plays devil’s advocate — asks the blunt questions residents, shopkeepers, and councillors are actually thinking.',
  founderPersona:
    'Grounded, straight-talking, passionate about local towns and tired of watching big tech hollow out local communities.',
};

export const PODCAST_CHAPTERS: PodcastChapter[] = [
  {
    id: 'chapter-1-intro',
    number: 1,
    shortTitle: '1. Intro: Why Not?',
    title: 'Intro: Flipping the Question',
    subtitle: 'Why "nice to have" isn’t good enough when local towns are fighting algorithm fatigue.',
    audienceBadge: 'Everyone',
    estimatedDuration: '~1 min 30s',
    accentColor: 'emerald',
    ctas: [
      { label: 'Explore Interactive Showcase', href: '/showcase' },
      { label: 'Browse Public Directory', href: '/public-directory' },
    ],
    turns: [
      {
        id: 'c1-t1',
        speaker: 'HOST',
        text: 'Welcome back. Today we’re talking about something every single town and village in the UK struggles with: staying connected without losing your mind to social media algorithms. Joining me is the founder of My Community Hub — a platform built from the ground up over the last two years. Now, normally on this show, I ask founders, "Why should people use your app?" But before we hit record, you told me you’d rather flip that on its head. You want to talk about "Why not?" That’s a bold pitch.',
      },
      {
        id: 'c1-t2',
        speaker: 'FOUNDER',
        text: 'It is, because if you’re asking people to change a daily habit, "we’re nice to have" isn’t good enough. We’ve spent two years building this specifically around the cracks in how towns currently communicate. When you actually look at what’s on the table for residents, independent businesses, community councils, and even regional authorities or national brands — the real question isn’t "Why should I try this?" It’s "Honestly, what’s stopping you?"',
      },
      {
        id: 'c1-t3',
        speaker: 'HOST',
        text: 'Alright, challenge accepted. I’m going to put on every hat today — the sceptical resident, the busy shop owner, the stretched-thin councillor, the traveller passing through, and the regional director — and try to poke holes in it. Ready?',
      },
      {
        id: 'c1-t4',
        speaker: 'FOUNDER',
        text: 'Fire away.',
      },
    ],
  },
  {
    id: 'chapter-2-residents',
    number: 2,
    shortTitle: '2. Residents',
    title: 'Segment 1: The Sceptical Resident (Personal Accounts)',
    subtitle: 'Chronological feeds, zero data harvesting, local trading, jobs, and no login wall to browse shops.',
    audienceBadge: 'Free Personal Account',
    estimatedDuration: '~2 min 30s',
    accentColor: 'teal',
    ctas: [
      { label: 'Create Free Resident Account', href: '/signup/personal' },
      { label: 'Browse Public Directory (No Login)', href: '/public-directory' },
    ],
    turns: [
      {
        id: 'c2-t1',
        speaker: 'HOST',
        text: 'Let’s start with the everyday local. I’ve already got Facebook, I’ve got three neighbourhood WhatsApp groups, and I’ve got my phone buzzing all day. Why on earth would I sign up to another thing?',
      },
      {
        id: 'c2-t2',
        speaker: 'FOUNDER',
        text: 'Tell me honestly — when was the last time you saw a post on Facebook about a local event, a road closure, or a lost dog… three days after it happened?',
      },
      {
        id: 'c2-t3',
        speaker: 'HOST',
        text: 'Literally last week. Found out about a charity bake sale on Monday morning.',
      },
      {
        id: 'c2-t4',
        speaker: 'FOUNDER',
        text: 'Exactly. Mainstream social media isn’t built to inform your town; it’s built to keep you scrolling so they can sell ads. An algorithm decides if you see a snow-pass closure or your local butcher’s weekend deal. On Community Hub, the feed is strictly chronological. Zero algorithm. You get local job vacancies and job-seeker profiles, a scam-free parish Buy, Swap & Sell board, Lost & Found with a private inquiry inbox, live bus and rail info, defibrillator and EV charger maps, and doorstep community courier deliveries — all in one calm, clean place.',
      },
      {
        id: 'c2-t5',
        speaker: 'HOST',
        text: 'Okay, I hear you. But here’s the catch — you say Personal Accounts are 100% free for residents and visitors. Everyone knows that if something is free, you are the product. Are you tracking people and selling their data?',
      },
      {
        id: 'c2-t6',
        speaker: 'FOUNDER',
        text: 'Not a chance. We never track or monetise personal data, and residents can even post anonymously on the feed, forum, or lost and found whenever they want privacy. The platform is funded transparently by commercial business subscriptions and regional sponsors — never by harvesting resident profiles. In fact, you don’t even need an account to browse the Public Business Directory. You only grab a free Personal account when you want to post, trade, message a seller, vote in local polls, or receive live emergency alerts.',
      },
      {
        id: 'c2-t7',
        speaker: 'HOST',
        text: 'No cost, no data harvesting, and no algorithm burying urgent local news. Hard to argue with "why not" there.',
      },
    ],
  },
  {
    id: 'chapter-3-networks-travel',
    number: 3,
    shortTitle: '3. Connected Towns & GPS',
    title: 'Segment 2: Connected Valleys, Split Cities & Smart GPS Travel',
    subtitle: 'How neighbouring villages or city wards team up without losing independence — plus GPS travel prompts.',
    audienceBadge: 'Networks & Visitors',
    estimatedDuration: '~2 min 30s',
    accentColor: 'sky',
    ctas: [
      { label: 'About Our Platform Features', href: '/about?source=login' },
      { label: 'Try Interactive Demo', href: '/showcase' },
    ],
    turns: [
      {
        id: 'c3-t1',
        speaker: 'HOST',
        text: 'Let me throw a real geography problem at you. Some places are tiny villages five miles apart down a valley. Other places — take a city like Inverness — might be split into eight separate Community Council areas. Doesn’t hyper-local fencing risk chopping neighbours off from each other?',
      },
      {
        id: 'c3-t2',
        speaker: 'FOUNDER',
        text: 'We thought long and hard about that, and we solved it with Equal-Partner Community Networks. Every single village or city ward keeps its own independent hub, its own local leadership, and 100% of its own local community fund. Nobody gets swallowed up. But neighbouring communities can invite each other to form a named collective group — like "Spey Valley" or "City of Inverness".',
      },
      {
        id: 'c3-t3',
        speaker: 'HOST',
        text: 'So what does that look like when a resident opens the app?',
      },
      {
        id: 'c3-t4',
        speaker: 'FOUNDER',
        text: 'You still open straight into your own registered home community as normal. Right on your Welcome Card, you’ll see a notice saying your hub is linked with that wider group. One click switches your view to the whole collective network — bringing together the Business Directory, Jobs Board, Events, What’s On, Lost & Found, Social Feed, and Buy, Swap & Sell across every partner community that has accepted membership, each clearly badged with which town it comes from.',
      },
      {
        id: 'c3-t5',
        speaker: 'HOST',
        text: 'And what if I’m out on the road — driving up the coast on holiday or visiting another town for the day?',
      },
      {
        id: 'c3-t6',
        speaker: 'FOUNDER',
        text: 'If you’re on a GPS-enabled mobile device — and we deliberately restrict this to real GPS devices, never desktop or laptop broadband IPs that might route halfway across the country — the app recognises when you enter another mapped community’s boundary. It sends a gentle Community Travel Notice asking if you’d like to step in and see what’s happening there. And if it’s just a town you drive through every morning for work, one tap adds it to your personal Commute Ignore List so it never bothers you again.',
      },
    ],
  },
  {
    id: 'chapter-4-businesses',
    number: 4,
    shortTitle: '4. Local Businesses',
    title: 'Segment 3: The High Street (Business Accounts, SEO & 0% Till)',
    subtitle: 'Google-indexed storefronts, 70% local community give-back, local couriers, and a 0% commission mobile till.',
    audienceBadge: 'Business & Courier',
    estimatedDuration: '~3 min',
    accentColor: 'purple',
    ctas: [
      { label: 'Open a Business Account', href: '/signup/business' },
      { label: 'View Live Public Directory', href: '/public-directory' },
      { label: 'Test-Drive Oakridge Sandbox', href: '/showcase' },
    ],
    turns: [
      {
        id: 'c4-t1',
        speaker: 'HOST',
        text: 'Let’s switch hats. I run an independent shop, café, or local trade. I’m flat out all week, and every month someone tries to sell me a listing on a "local directory" that nobody ever looks at. Why should I care about a Business Account here?',
      },
      {
        id: 'c4-t2',
        speaker: 'FOUNDER',
        text: 'Because we didn’t build a dusty Yellow Pages clone — we built a live Digital High Street wired into both the town’s daily app and Google search. On social media today, maybe 5% of your own followers see your post unless you pay a global tech giant to "boost" it to people living two streets away. Here, verified locals see your storefront, products, events, and offers organically. Even better, your business landing page and product showcase are open and searchable on Google — clearly badged with your home community so shoppers immediately know whether you’re local or offer local courier delivery.',
      },
      {
        id: 'c4-t3',
        speaker: 'HOST',
        text: 'Still, margins are tight on the high street. Why spend my marketing budget here instead of anywhere else?',
      },
      {
        id: 'c4-t4',
        speaker: 'FOUNDER',
        text: 'Two massive reasons. First: when you pay a global ad network or delivery app, that money leaves your town forever. With us, 70% of your listing subscription goes straight back into your own home Community Council fund — paying for local projects, Christmas lights, repairs, and civil resilience. And if your town joins a collective valley or city network, your business gets discovered across all those linked towns while 100% of that 70% give-back still stays in your own community.',
      },
      {
        id: 'c4-t5',
        speaker: 'HOST',
        text: 'And the second reason?',
      },
      {
        id: 'c4-t6',
        speaker: 'FOUNDER',
        text: 'Every subscribed Business and Enterprise listing unlocks our Market & Event Mobile Till at no extra platform cut. You can take QR or card payments at weekend markets, pop-up stalls, or trade jobs with 0% platform commission — only standard transparent Stripe processing fees apply. Pair that with verified Local Community Couriers so local delivery fees stay with a local driver instead of a 30%-commission gig giant, and your subscription pays for itself.',
      },
      {
        id: 'c4-t7',
        speaker: 'HOST',
        text: 'What if I’m terrible with tech and don’t have time to learn a complicated dashboard?',
      },
      {
        id: 'c4-t8',
        speaker: 'FOUNDER',
        text: 'Jump into our Oakridge Show Home sandbox first — no sign-up needed. If you can type your opening hours or snap a photo of a daily special on your phone, you’ve already mastered it.',
      },
    ],
  },
  {
    id: 'chapter-5-leaders',
    number: 5,
    shortTitle: '5. Community Councils',
    title: 'Segment 4: Decision Makers (Community Leader Accounts)',
    subtitle: '£0 cost to the public purse, 70% recurring funding, ISO 22301 emergency alerts, and A4 QR consultations.',
    audienceBadge: 'Leaders & Councils',
    estimatedDuration: '~3 min',
    accentColor: 'amber',
    ctas: [
      { label: 'Community Revenue Calculator', href: '/showcase/leader-value' },
      { label: 'Register as Community Leader', href: '/signup/leader' },
    ],
    turns: [
      {
        id: 'c5-t1',
        speaker: 'HOST',
        text: 'Alright, let’s talk to the people who are usually the hardest sell of all: Community Councils, development trusts, and parish groups. Budgets are on the floor and volunteers are burned out. How do you pitch a Community Leader Account to them?',
      },
      {
        id: 'c5-t2',
        speaker: 'FOUNDER',
        text: 'I start with two words: zero pounds. There is £0 upfront cost and £0 ongoing licence fee to the public purse. In fact, it reverses the usual council headache. Instead of draining the budget, it generates recurring local funding through that 70% revenue share from local business subscriptions, plus a 0%-commission Community Event Till for gala days and fundraisers. We built an interactive Community Revenue Calculator right in the Showcase so any council can plug in their town’s numbers and see their projected annual income in black and white.',
      },
      {
        id: 'c5-t3',
        speaker: 'HOST',
        text: 'Generating funds without spending public money is huge. What about actual civic resilience and day-to-day governance?',
      },
      {
        id: 'c5-t4',
        speaker: 'FOUNDER',
        text: 'Think about the last big winter storm, flood, or A-road closure. Posting a warming-centre address on Facebook leaves half the town out, and the algorithm shows it to the other half six hours too late. We aligned Community Hub with ISO 22301 civil resilience standards. Leaders get an instant Emergency Alert Beacon, automated Daily Morning Briefings pulling live weather, official road closures, and school alerts for that exact community, and 1-Click Printable Emergency Grab-Bag plans.',
      },
      {
        id: 'c5-t5',
        speaker: 'HOST',
        text: 'And what about residents who aren’t glued to apps — older residents who still read notices in the post office window?',
      },
      {
        id: 'c5-t6',
        speaker: 'FOUNDER',
        text: 'Every community Survey and Digital Petition includes a 1-Click Print-Ready A4 QR Poster generator. Print it off, stick it in the bakery window, library, or village hall noticeboard, and anyone walking past can scan it with their phone camera to have their say. Digital and physical community working hand in hand.',
      },
    ],
  },
  {
    id: 'chapter-6-scale',
    number: 6,
    shortTitle: '6. Regional & National',
    title: 'Segment 5: The Big Picture (Regional, Enterprise & National)',
    subtitle: 'National Parks, Regional Authorities, multi-branch Enterprises, and ethical National Sponsors.',
    audienceBadge: 'Regional, Enterprise & National',
    estimatedDuration: '~2 min 30s',
    accentColor: 'indigo',
    ctas: [
      { label: 'Compare All 6 Account Types', href: '/signup/account-type' },
      { label: 'Advertise With Us', href: '/directory/advertise' },
    ],
    turns: [
      {
        id: 'c6-t1',
        speaker: 'HOST',
        text: 'That covers towns and valleys brilliantly. But severe weather doesn’t stop at the parish boundary, and neither do regional transport networks or multi-branch brands. Where do the larger organisations fit in?',
      },
      {
        id: 'c6-t2',
        speaker: 'FOUNDER',
        text: 'We built three dedicated scale tiers: Regional Network Accounts, Enterprise Accounts, and National Advertisers.',
      },
      {
        id: 'c6-t3',
        speaker: 'HOST',
        text: 'Walk me through a Regional Network Account — say for a National Park authority, destination tourism board, or Regional Council.',
      },
      {
        id: 'c6-t4',
        speaker: 'FOUNDER',
        text: 'A Regional Authority draws its regional polygon across dozens of towns and gets a bird’s-eye command hub. They can push regional ranger or transit broadcasts, run cross-region public consultations, host a regional public showcase and photo gallery, and help disperse visitor footfall into smaller independent high streets rather than letting every tourist bottleneck in one honey-pot car park.',
      },
      {
        id: 'c6-t5',
        speaker: 'HOST',
        text: 'And Enterprise and National Advertisers? Big brands already have massive ad agencies — why come here?',
      },
      {
        id: 'c6-t6',
        speaker: 'FOUNDER',
        text: 'Because consumers are blind to intrusive banner ads — or actively blocking them. On Community Hub, a regional multi-site Enterprise or National Sponsor stands respectfully alongside verified local businesses in a trusted, clutter-free town square, complete with their own public Google-searchable showcase. Best of all, because their sponsorship feeds directly into local Community Funds, residents actually see that brand investing back into their town. You simply cannot buy that level of genuine civic goodwill on a surveillance ad network.',
      },
    ],
  },
  {
    id: 'chapter-7-outro',
    number: 7,
    shortTitle: '7. The 5-Minute Test',
    title: 'Outro: The Final "Why Not?"',
    subtitle: 'How every tier feeds the local ecosystem — and where to test it right now with zero sign-up.',
    audienceBadge: 'Take a Look',
    estimatedDuration: '~1 min',
    accentColor: 'rose',
    ctas: [
      { label: 'Browse Public Directory', href: '/public-directory' },
      { label: 'Open Interactive Showcase', href: '/showcase' },
      { label: 'Choose Your Account Type', href: '/signup/account-type' },
    ],
    turns: [
      {
        id: 'c7-t1',
        speaker: 'HOST',
        text: 'Listening to you lay all six account tiers out side by side, it genuinely clicks how the whole ecosystem feeds itself. Residents get a calmer, safer town hub for free; businesses get Google visibility, a 0% mobile till, and local reach; councils get emergency resilience and 70% recurring funding instead of another bill; and regional partners get real-world local impact.',
      },
      {
        id: 'c7-t2',
        speaker: 'FOUNDER',
        text: 'That’s the whole philosophy. We didn’t spend two years building this to compete with viral videos or global outrage feeds. We built it so local communities finally own their digital town square again.',
      },
      {
        id: 'c7-t3',
        speaker: 'HOST',
        text: 'So for anyone listening or reading right now — resident, shopkeeper, or councillor — what’s the best five-minute test?',
      },
      {
        id: 'c7-t4',
        speaker: 'FOUNDER',
        text: 'Right here from the front page, browse the Public Business Directory with no login at all, or open the Interactive Showcase to test-drive the Oakridge Show Home and the Community Revenue Calculator. Spend five minutes clicking around, and ask yourself honestly: why wouldn’t our town have this?',
      },
      {
        id: 'c7-t5',
        speaker: 'HOST',
        text: 'Fair challenge. All the direct links are right below this player, along with the complete Q&A guide to every feature on the platform. Thanks for walking us through it.',
      },
      {
        id: 'c7-t6',
        speaker: 'FOUNDER',
        text: 'Appreciate it — thanks for having me.',
      },
    ],
  },
];

export const QA_CATEGORIES: QaCategoryMeta[] = [
  {
    key: 'all',
    label: 'All Topics',
    description: 'Every common question across all 6 account types and platform tools.',
  },
  {
    key: 'residents',
    label: 'Residents & Visitors',
    description: 'Free Personal accounts, feeds, Buy/Swap/Sell, Lost & Found, Jobs, and local info.',
  },
  {
    key: 'travel-networks',
    label: 'Connected Towns & GPS',
    description: 'Equal-Partner Community Networks, Collective Group views, and GPS Travel Notices.',
  },
  {
    key: 'businesses',
    label: 'Local Shops & Couriers',
    description: 'Business listings, 70% give-back, Google SEO pages, 0% Mobile Till, and Couriers.',
  },
  {
    key: 'leaders',
    label: 'Councils & Leaders',
    description: '£0 cost setup, 70% revenue share, ISO 22301 emergency tools, and A4 QR consultations.',
  },
  {
    key: 'regional-enterprise',
    label: 'Regional, Enterprise & National',
    description: 'Multi-community Regional Authorities, multi-site Enterprises, and National Sponsors.',
  },
  {
    key: 'privacy-tech',
    label: 'Privacy, Security & App',
    description: 'Data protection, anonymous posting, PWA phone install, and Oakridge demo sandbox.',
  },
];

export const MASTER_QA_ITEMS: MasterQaItem[] = [
  // ── Residents & Visitors ──
  {
    id: 'qa-res-free',
    category: 'residents',
    question: 'Is a Resident Personal Account really 100% free — and what is the catch?',
    answer:
      'Yes — Personal Accounts are permanently free for residents and visitors, with zero hidden tiers and zero personal data harvesting. The platform is funded transparently by commercial business subscriptions, enterprise partners, and national sponsors rather than selling resident data or running engagement-bait algorithms.',
    highlights: ['£0 forever for residents', 'Strict chronological feeds (zero algorithm)', 'Zero personal data sold to third parties'],
    ctaLabel: 'Join Free as a Resident',
    ctaHref: '/signup/personal',
  },
  {
    id: 'qa-res-no-login',
    category: 'residents',
    question: 'What can the public view without creating an account or logging in?',
    answer:
      'Anyone — including tourists, passers-by, and Google Search visitors — can freely browse our Public Business Directory, view individual business landing pages and product showcases, explore Enterprise & National partner profiles, listen to this Podcast & Q&A guide, and test-drive the entire Oakridge Show Home interactive demo without logging in. Creating a free account is only required when you want to post, buy, apply for jobs, message sellers, vote in consultations, or receive local alerts.',
    ctaLabel: 'Browse Public Directory',
    ctaHref: '/public-directory',
  },
  {
    id: 'qa-res-daily',
    category: 'residents',
    question: 'What everyday local tools do residents get inside their community hub?',
    answer:
      'Everything a town normally scatters across twenty different Facebook pages and council PDFs lives in one clean hub: a chronological Social Feed, Events & What’s On calendars, Local News, a 21-day Buy, Swap & Sell trading board, a 28-day Lost & Found recovery board, a Local Jobs & Job-Seekers board, Community Forum, Guest Book, live Weather, Bus/Rail/Taxi & EV/Defibrillator maps, School Closures, Roadworks, Polls, Petitions, Surveys, and even a "Time Wasters" arcade (Checkers, music instruments, and brain games).',
  },
  {
    id: 'qa-res-inquiries',
    category: 'residents',
    question: 'How do residents contact someone about a Buy, Swap & Sell item or a Lost & Found report safely?',
    answer:
      'You never have to publish your personal phone number or home address on a public board. Clicking "Contact Seller" on Buy, Swap & Sell or messaging a reporter on Lost & Found opens a private, item-linked thread inside your "My Inquiries" inbox — keeping general users focused purely on genuine listing inquiries without unsolicited spam or public user directories.',
  },
  {
    id: 'qa-res-jobs',
    category: 'residents',
    question: 'Can residents advertise themselves for work as well as browse job vacancies?',
    answer:
      'Yes! Alongside local employers posting job vacancies, any logged-in resident can publish a 28-day "Job Seeker Profile" showcasing their skills, availability date, CV/portfolio links, and preferred contact details so local high-street employers can hire local talent directly.',
  },

  // ── Connected Towns & GPS Travel ──
  {
    id: 'qa-net-collective',
    category: 'travel-networks',
    question: 'How do "Community Networks" (Collective Groups) work for valleys or split cities?',
    answer:
      'Cities like Inverness (which has multiple Community Council wards) or neighbouring valley towns like Grantown-on-Spey, Aviemore, and Carrbridge can form an Equal-Partner Community Network (up to 15 linked communities). Each community stays 100% independent — and no community is shown or shared in a network until its Leader explicitly accepts the invitation. Once linked, residents see a one-click toggle on their Welcome Card to switch between their individual home hub and the combined Collective Group view.',
    highlights: [
      'Shares Business Directory, Jobs, Events, What’s On, News, Charities, Adverts, Social Feed, Lost & Found, and Buy/Swap/Sell',
      'Local shopping carts & couriers remain safely scoped to each individual community',
      '70% business subscription give-back still goes 100% to each business’s own home community',
    ],
  },
  {
    id: 'qa-net-visiting',
    category: 'travel-networks',
    question: 'Can I visit other communities across the UK without changing my registered home community?',
    answer:
      'Absolutely. Your registered Home Community is permanently protected, while our Community Map and "Visit Another Community" switcher let you step into any mapped community across the UK as a visitor. While visiting, 100% of the weather, travel, road alerts, events, and local boards dynamically switch to show that visited town, and a single "Return Home" button brings you straight back.',
  },
  {
    id: 'qa-net-gps',
    category: 'travel-networks',
    question: 'What are GPS Community Travel Notices — and will they annoy me on my daily commute?',
    answer:
      'When you travel into the mapped boundary of another registered community on a real GPS-enabled smartphone or tablet, the app can gently notify you ("We’ve located you in Ullapool — would you like to visit this community?"). We never run this on desktop PCs or laptops because broadband IP addresses often resolve hundreds of miles away. Your own home community is automatically ignored, and if you drive through neighbouring towns on your daily commute, one tap adds them to your Commute Ignore List until you choose to unmute them.',
  },

  // ── Local Shops & Couriers ──
  {
    id: 'qa-biz-giveback',
    category: 'businesses',
    question: 'Where does a local Business subscription go — how does the 70% community give-back work?',
    answer:
      'Unlike global tech platforms that extract 100% of advertising spend out of your town, 70% of net local business listing subscription revenue is ring-fenced for the business’s own local Community Council / Hub fund (with transparent Stripe split accounting). Your marketing budget promotes your business every day while simultaneously funding your own town’s projects and resilience.',
    ctaLabel: 'Register a Local Business',
    ctaHref: '/signup/business',
  },
  {
    id: 'qa-biz-google-seo',
    category: 'businesses',
    question: 'Can customers find my Community Hub business page and products on Google Search?',
    answer:
      'Yes! Individual Business, Enterprise, and National Partner landing pages — along with storefront product listings — are publicly crawlable and indexed for Google and search engines (complete with structured SEO metadata and dynamic sitemaps). Every public page clearly highlights the local community the business belongs to so browsers immediately know whether a shop is high-street collection/local delivery only, and shoppers simply log in when they are ready to purchase.',
    ctaLabel: 'See Live Public Directory',
    ctaHref: '/public-directory',
  },
  {
    id: 'qa-biz-mobile-till',
    category: 'businesses',
    question: 'How does the 0% Commission Market & Event Mobile Till work?',
    answer:
      'Any Business or Enterprise account with at least one active subscribed listing (as well as Community Leaders and verified Couriers) gets built-in access to our Mobile Point-of-Sale Till. You can ring up items or custom amounts at farmers’ markets, craft stalls, trade call-outs, or community events via instant QR / Stripe checkout. Community Hub takes 0% platform commission on till transactions — only standard Stripe card processing fees apply at the till.',
    highlights: ['0% Community Hub platform commission', 'Transparent Stripe fee notice built right into the till', 'Ideal for markets, pop-ups, mobile trades & galas'],
  },
  {
    id: 'qa-biz-couriers',
    category: 'businesses',
    question: 'How does the Local Community Courier model work?',
    answer:
      'Each community can appoint a verified Local Community Courier approved by the local Community Leader. When residents order from local High Street storefronts, delivery fees stay with a trusted local driver who knows the area — complete with a dedicated Courier Dashboard, order routing, financials, and mobile till — instead of losing 25%–35% of every high-street order to national delivery apps.',
  },

  // ── Community Councils & Leaders ──
  {
    id: 'qa-lead-cost',
    category: 'leaders',
    question: 'Does a Community Council or Development Trust pay anything to launch or run a hub?',
    answer:
      'Nothing at all — £0 setup cost and £0 monthly software fee for verified Community Leaders. Even if our platform team provisionally maps a town boundary and seeds initial local info to help get things rolling, the incoming local Community Council can claim full control, review or adjust their polygon boundary, connect their community Stripe account, and immediately begin receiving their 70% local revenue share.',
    ctaLabel: 'Open Council Revenue Calculator',
    ctaHref: '/showcase/leader-value',
  },
  {
    id: 'qa-lead-emergency',
    category: 'leaders',
    question: 'What civil emergency and resilience tools do Community Leaders get?',
    answer:
      'The Leader Back Office includes an ISO 22301-aligned Civil Emergency & Resilience suite: instant Amber and Red Emergency Alert Beacons, SOP playbooks, compliance checklists, rest/warming-centre mapping, 1-Click Printable Emergency Grab-Bag PDFs for residents, live official + resident-flagged Road Closure boards, School Closure feeds, and automated Daily Morning Briefings.',
  },
  {
    id: 'qa-lead-qr-posters',
    category: 'leaders',
    question: 'How can councils include residents who don’t normally check websites or social media?',
    answer:
      'Our Surveys, Consultations,Polls, and Digital Petitions include an automatic A4 Print-Ready QR Poster generator (plus community QR posters in the Back Office). Councils and local groups can print clean, branded posters in one click for noticeboards, libraries, doctor’s surgeries, and shop windows — letting any passer-by scan straight into the consultation.',
  },
  {
    id: 'qa-lead-team',
    category: 'leaders',
    question: 'Can a Community Leader share the workload with a local committee, reporters, or Police Liaison?',
    answer:
      'Yes. Community Leaders don’t have to run everything solo — you can invite committee team members (Vice-President, Moderator, Editor, Broadcaster), approve local Community Reporters to write and proofread local news stories, and connect a verified Police Liaison Officer who receives secure access strictly to crime-category community reports.',
  },

  // ── Regional, Enterprise & National ──
  {
    id: 'qa-reg-authority',
    category: 'regional-enterprise',
    question: 'What is the difference between an Equal-Partner Community Network and a Regional Network Account?',
    answer:
      'They complement each other at two different levels! An Equal-Partner Community Network is a peer-to-peer group formed by neighbouring Community Leaders (like 4 valley towns or 8 city wards pooling their day-to-day feeds and directory). A Regional Network Account is a dedicated strategic dashboard for overarching bodies — such as National Park Authorities, Regional Councils, or Tourism Boards — giving them regional polygon mapping, cross-region emergency/ranger broadcasts, regional surveys, and a public regional showcase.',
    ctaLabel: 'Compare Account Types',
    ctaHref: '/signup/account-type',
  },
  {
    id: 'qa-reg-enterprise',
    category: 'regional-enterprise',
    question: 'Who should choose an Enterprise Account vs a National Advertiser Account?',
    answer:
      'Choose an Enterprise Account if you operate multiple branches, regional service groups, or multi-town storefronts & events (you also get multi-community targeting, public SEO company profiles, group enquiry management, and the 0% Mobile Till once subscribed). Choose a National Advertiser Account if you are a nationwide or multi-region brand looking to run high-trust sponsored campaigns across targeted UK communities while visibly contributing to local Community Funds.',
    ctaLabel: 'Explore Advertising Options',
    ctaHref: '/directory/advertise',
  },

  // ── Privacy, Security & App ──
  {
    id: 'qa-priv-anon',
    category: 'privacy-tech',
    question: 'Can residents keep their profile private or post anonymously?',
    answer:
      'Yes. Residents can toggle "Public Profile" off in their account privacy settings or tick "Post Anonymously" on individual social feed posts, forum topics, lost & found alerts, guestbook reviews, and community issue reports. Public viewers see "Anonymous Neighbor", while safety accountability is preserved securely behind the scenes.',
  },
  {
    id: 'qa-priv-pwa',
    category: 'privacy-tech',
    question: 'Do I need an App Store download, and how do mobile notifications work?',
    answer:
      'Community Hub is built as a modern Progressive Web App (PWA) so it works instantly on any iPhone, Android phone, tablet, or desktop browser without App Store gatekeeping. When you add it to your mobile Home Screen and enable Web Push notifications, urgent community announcements, leader invites, and alerts can ping your device even when the browser tab is closed — and basic offline caching keeps our emergency showcase reachable if signal drops.',
  },
  {
    id: 'qa-priv-sandbox',
    category: 'privacy-tech',
    question: 'Can I test the dashboards before registering my own account?',
    answer:
      'Yes! Click "Interactive Showcase & Demo" on the login page to launch the isolated Oakridge Show Home sandbox. You can switch personas between Resident, Shopkeeper, Community Leader, Regional Authority, and Brand Partner to experience the real dashboards risk-free.',
    ctaLabel: 'Launch Interactive Demo',
    ctaHref: '/showcase',
  },
];
