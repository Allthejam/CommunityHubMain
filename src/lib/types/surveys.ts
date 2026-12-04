export type SurveyCategory =
  | 'Council & Planning'
  | 'Schools & Childcare'
  | 'Transport & Roads'
  | 'Health & Wellbeing'
  | 'Local Business'
  | 'Environment'
  | 'Events & Culture'
  | 'General Community';

export const SURVEY_CATEGORIES: SurveyCategory[] = [
  'Council & Planning',
  'Schools & Childcare',
  'Transport & Roads',
  'Health & Wellbeing',
  'Local Business',
  'Environment',
  'Events & Culture',
  'General Community',
];

export type SurveyQuestionType = 'single_choice' | 'multi_choice' | 'rating' | 'text';

export interface SurveyQuestion {
  id: string;
  prompt: string;
  type: SurveyQuestionType;
  required: boolean;
  options?: string[];
}

export type PosterAccentTheme = 'teal' | 'indigo' | 'emerald' | 'amber' | 'rose';

export interface CommunitySurvey {
  id: string;
  scope: 'community' | 'regional';
  communityId?: string;
  communityName?: string;
  regionalNetworkId?: string;
  regionalNetworkName?: string;
  targetCommunityIds?: string[];
  mode: 'external' | 'native';
  title: string;
  subtitle?: string;
  category: SurveyCategory;
  description: string;
  keyPoints: string[];
  audience: string;
  organiserName: string;
  organiserContact?: string;
  estimatedMinutes: string;
  isAnonymous: boolean;
  externalUrl?: string;
  questions?: SurveyQuestion[];
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  posterImageUrl?: string;
  posterFileName?: string;
  coverImageUrl?: string;
  posterAccentColor?: PosterAccentTheme;
  approvalStatus: 'pending' | 'approved' | 'declined';
  declineReason?: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByRole: 'member' | 'leader' | 'regional';
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  clicksCount: number;
  responsesCount: number;
  posterDownloadsCount: number;
  respondedUids?: string[];
  createdAt: string;
  updatedAt: string;
}

export type SurveyLifecycleStatus = 'pending' | 'declined' | 'scheduled' | 'live' | 'closed';

export function getLondonTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getSurveyLifecycleStatus(
  survey: Pick<CommunitySurvey, 'approvalStatus' | 'startDate' | 'endDate'>,
  todayIso = getLondonTodayIso()
): SurveyLifecycleStatus {
  if (survey.approvalStatus === 'pending') return 'pending';
  if (survey.approvalStatus === 'declined') return 'declined';
  if (survey.startDate && todayIso < survey.startDate) return 'scheduled';
  if (survey.endDate && todayIso > survey.endDate) return 'closed';
  return 'live';
}

export function getDaysRemaining(endDate: string, todayIso = getLondonTodayIso()): number {
  const fromMs = Date.parse(`${todayIso}T00:00:00Z`);
  const toMs = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

export function formatSurveyDate(isoDate?: string): string {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
