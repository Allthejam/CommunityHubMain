'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ClipboardList,
  ExternalLink,
  ListChecks,
  Plus,
  Trash2,
  Upload,
  Loader2,
  Calendar,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  SURVEY_CATEGORIES,
  type PosterAccentTheme,
  type SurveyCategory,
  type SurveyQuestion,
  type SurveyQuestionType,
  getLondonTodayIso,
} from '@/lib/types/surveys';
import { createSurveyAction } from '@/lib/actions/surveyActions';

function addDaysIso(baseIso: string, days: number): string {
  const ms = Date.parse(`${baseIso}T00:00:00Z`) + days * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

async function compressImageToDataUrl(file: File, maxDim = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Could not read image file.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Could not load file.'));
    reader.readAsDataURL(file);
  });
}

interface CreateSurveyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uid: string;
  scope: 'community' | 'regional';
  communityId?: string;
  communityName?: string;
  regionalNetworkId?: string;
  regionalNetworkName?: string;
  targetCommunityIds?: string[];
  autoApproves: boolean;
  onCreated: () => void;
}

export function CreateSurveyDialog({
  open,
  onOpenChange,
  uid,
  scope,
  communityId,
  communityName,
  regionalNetworkId,
  regionalNetworkName,
  targetCommunityIds,
  autoApproves,
  onCreated,
}: CreateSurveyDialogProps) {
  const { toast } = useToast();
  const todayIso = React.useMemo(() => getLondonTodayIso(), []);
  const defaultEndIso = React.useMemo(() => addDaysIso(todayIso, 30), [todayIso]);

  const [mode, setMode] = React.useState<'external' | 'native'>('external');
  const [title, setTitle] = React.useState('');
  const [subtitle, setSubtitle] = React.useState('');
  const [category, setCategory] = React.useState<SurveyCategory>('Council & Planning');
  const [organiserName, setOrganiserName] = React.useState('');
  const [organiserContact, setOrganiserContact] = React.useState('');
  const [audience, setAudience] = React.useState('Open to all local residents, families & businesses');
  const [estimatedMinutes, setEstimatedMinutes] = React.useState('3–5 minutes');
  const [isAnonymous, setIsAnonymous] = React.useState(true);
  const [description, setDescription] = React.useState('');
  const [keyPointsText, setKeyPointsText] = React.useState('');
  const [externalUrl, setExternalUrl] = React.useState('');
  const [startDate, setStartDate] = React.useState(todayIso);
  const [endDate, setEndDate] = React.useState(defaultEndIso);
  const [posterImageUrl, setPosterImageUrl] = React.useState('');
  const [posterFileName, setPosterFileName] = React.useState('');
  const [posterAccentColor, setPosterAccentColor] = React.useState<PosterAccentTheme>('teal');
  const [questions, setQuestions] = React.useState<SurveyQuestion[]>([
    {
      id: 'q_1',
      prompt: '',
      type: 'single_choice',
      required: true,
      options: ['Option 1', 'Option 2'],
    },
  ]);
  const [saving, setSaving] = React.useState(false);

  const resetForm = () => {
    setMode('external');
    setTitle('');
    setSubtitle('');
    setCategory('Council & Planning');
    setOrganiserName('');
    setOrganiserContact('');
    setAudience('Open to all local residents, families & businesses');
    setEstimatedMinutes('3–5 minutes');
    setIsAnonymous(true);
    setDescription('');
    setKeyPointsText('');
    setExternalUrl('');
    setStartDate(todayIso);
    setEndDate(defaultEndIso);
    setPosterImageUrl('');
    setPosterFileName('');
    setPosterAccentColor('teal');
    setQuestions([
      {
        id: 'q_1',
        prompt: '',
        type: 'single_choice',
        required: true,
        options: ['Option 1', 'Option 2'],
      },
    ]);
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({
        variant: 'destructive',
        title: 'Image file required',
        description: 'Please upload a JPG, PNG, or WebP poster image.',
      });
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPosterImageUrl(dataUrl);
      setPosterFileName(file.name);
      toast({ title: 'Poster attached', description: `${file.name} ready for residents to download.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Upload failed', description: err?.message || 'Error reading image.' });
    }
  };

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        id: `q_${Date.now()}`,
        prompt: '',
        type: 'single_choice',
        required: true,
        options: ['Option 1', 'Option 2'],
      },
    ]);
  };

  const updateQuestion = (index: number, patch: Partial<SurveyQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const removeQuestion = (index: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const keyPoints = keyPointsText
      .split('\n')
      .map((s) => s.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);

    const res = await createSurveyAction({
      uid,
      scope,
      communityId,
      communityName,
      regionalNetworkId,
      regionalNetworkName,
      targetCommunityIds,
      mode,
      title,
      subtitle,
      category,
      description,
      keyPoints,
      audience,
      organiserName,
      organiserContact,
      estimatedMinutes,
      isAnonymous,
      externalUrl,
      questions: mode === 'native' ? questions : [],
      startDate,
      endDate,
      posterImageUrl,
      posterFileName,
      posterAccentColor,
    });
    setSaving(false);

    if (res.success) {
      toast({
        title:
          res.approvalStatus === 'approved'
            ? 'Survey Published!'
            : 'Survey Submitted for Leader Approval',
        description:
          res.approvalStatus === 'approved'
            ? `Live from ${startDate} until ${endDate}, with a printable QR poster ready immediately.`
            : 'Your community leader has been notified and will review your survey shortly.',
      });
      resetForm();
      onOpenChange(false);
      onCreated();
    } else {
      toast({ variant: 'destructive', title: 'Could not save survey', description: res.error });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-black">
            <ClipboardList className="h-5 w-5 text-teal-600" />
            {autoApproves ? 'Publish a Survey / Consultation' : 'Submit a Survey / Consultation'}
          </DialogTitle>
          <DialogDescription>
            {autoApproves
              ? 'Publishes straight away and automatically closes on the end date. Includes a downloadable A4 QR poster.'
              : 'Submitted surveys are sent to your Community Leader for quick approval before going live.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 text-xs">
          {/* Approval Indicator Banner */}
          <div
            className={`rounded-xl border p-3 flex items-center gap-2.5 ${
              autoApproves
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50/70 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200'
            }`}
          >
            {autoApproves ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <span className="font-medium">
              {autoApproves
                ? scope === 'regional'
                  ? `Publishing as Regional Authority (${regionalNetworkName || 'Region'}) — goes live across all member communities on the start date.`
                  : `Publishing as Community Leader (${communityName || 'Community'}) — goes live immediately on the start date.`
                : 'Your submission will be reviewed by your Community Leader before appearing publicly.'}
            </span>
          </div>

          {/* Mode Toggle */}
          <div className="space-y-1.5">
            <Label className="font-bold">Survey Format *</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('external')}
                className={`rounded-xl border-2 p-3 text-left transition-all ${
                  mode === 'external'
                    ? 'border-teal-600 bg-teal-50/60 dark:bg-teal-950/30'
                    : 'border-border hover:border-teal-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <ExternalLink className="h-4 w-4 text-teal-600" />
                  External Survey Link
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Link to JotForm, Microsoft Forms, Council portal, NHS, or Google Forms with a hub briefing &amp; printable poster.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode('native')}
                className={`rounded-xl border-2 p-3 text-left transition-all ${
                  mode === 'native'
                    ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30'
                    : 'border-border hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <ListChecks className="h-4 w-4 text-indigo-600" />
                  Built-in Interactive Form
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Build custom questions directly inside Community Hub with live counts &amp; CSV export.
                </p>
              </button>
            </div>
          </div>

          {/* Core Details */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="survey-title" className="font-bold">Survey Title *</Label>
              <Input
                id="survey-title"
                required
                maxLength={120}
                placeholder="e.g. Help shape the future of childcare in Badenoch & Strathspey"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="survey-subtitle" className="font-bold">Short Tagline (Optional)</Label>
              <Input
                id="survey-subtitle"
                maxLength={90}
                placeholder="e.g. Stronger childcare, brighter tomorrows"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Category *</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as SurveyCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SURVEY_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="survey-org" className="font-bold">Organiser / Partnership *</Label>
              <Input
                id="survey-org"
                required
                placeholder="e.g. Badenoch & Strathspey CPP & CALA"
                value={organiserName}
                onChange={(e) => setOrganiserName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="survey-contact" className="font-bold">Organiser Contact Email / Link</Label>
              <Input
                id="survey-contact"
                placeholder="e.g. info@calachildcare.co.uk"
                value={organiserContact}
                onChange={(e) => setOrganiserContact(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="survey-audience" className="font-bold">Who Can Take Part?</Label>
              <Input
                id="survey-audience"
                placeholder="e.g. Open to parents, carers, employers and businesses"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="survey-mins" className="font-bold">Estimated Time</Label>
              <Input
                id="survey-mins"
                placeholder="e.g. 3–5 minutes"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
              />
            </div>
          </div>

          {/* Mandatory Start & End Dates */}
          <div className="rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/40 dark:bg-sky-950/20 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="font-bold flex items-center gap-1.5 text-sky-900 dark:text-sky-200">
                <Calendar className="h-4 w-4 text-sky-600" />
                Active Run Window (Required — Auto-Closes on End Date)
              </Label>
              <Badge variant="outline" className="text-[10px]">Max 180 days</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="survey-start" className="font-semibold">Start Date *</Label>
                <Input
                  id="survey-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="survey-end" className="font-semibold">Closing Date *</Label>
                <Input
                  id="survey-end"
                  type="date"
                  required
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Description & Key Points */}
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="survey-desc" className="font-bold">Full Overview / Purpose *</Label>
              <Textarea
                id="survey-desc"
                required
                rows={3}
                placeholder="Explain why this survey is running and how responses will be used..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="survey-points" className="font-bold">
                Key Points Covered (Optional — one per line, also shown on A4 Poster)
              </Label>
              <Textarea
                id="survey-points"
                rows={3}
                placeholder={`What childcare families currently use and unmet demand\nBarriers such as cost, availability, opening hours, and transport\nImpact on local employers, recruitment, and retention`}
                value={keyPointsText}
                onChange={(e) => setKeyPointsText(e.target.value)}
              />
            </div>
          </div>

          {/* External URL OR Native Question Builder */}
          {mode === 'external' ? (
            <div className="space-y-1">
              <Label htmlFor="survey-url" className="font-bold">External Survey URL *</Label>
              <Input
                id="survey-url"
                type="url"
                required
                placeholder="https://form.jotform.com/..."
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
              />
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/30 dark:bg-indigo-950/20 p-3.5">
              <div className="flex items-center justify-between">
                <Label className="font-bold text-indigo-950 dark:text-indigo-200">
                  Interactive Questions ({questions.length})
                </Label>
                <Button type="button" size="sm" variant="outline" onClick={addQuestion} className="h-7 text-xs gap-1">
                  <Plus className="h-3.5 w-3.5" /> Add Question
                </Button>
              </div>
              {questions.map((q, idx) => (
                <div key={q.id} className="rounded-lg border bg-background p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-muted-foreground">Question {idx + 1}</span>
                    {questions.length > 1 && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-rose-600"
                        onClick={() => removeQuestion(idx)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <Input
                    required
                    placeholder="Enter your question..."
                    value={q.prompt}
                    onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <Select
                      value={q.type}
                      onValueChange={(v) => updateQuestion(idx, { type: v as SurveyQuestionType })}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="single_choice">Single Choice (Radio)</SelectItem>
                        <SelectItem value="multi_choice">Multiple Choice (Checkboxes)</SelectItem>
                        <SelectItem value="rating">1–5 Star Rating</SelectItem>
                        <SelectItem value="text">Open Text Answer</SelectItem>
                      </SelectContent>
                    </Select>
                    <label className="flex items-center gap-2 text-xs justify-end">
                      <Switch
                        checked={q.required}
                        onCheckedChange={(checked) => updateQuestion(idx, { required: checked })}
                      />
                      <span>Required</span>
                    </label>
                  </div>
                  {(q.type === 'single_choice' || q.type === 'multi_choice') && (
                    <div className="space-y-1.5 pl-2 border-l-2 border-indigo-200">
                      <Label className="text-[11px] text-muted-foreground">Choices (one per line)</Label>
                      <Textarea
                        rows={2}
                        value={(q.options || []).join('\n')}
                        onChange={(e) =>
                          updateQuestion(idx, {
                            options: e.target.value.split('\n'),
                          })
                        }
                        placeholder={`Yes\nNo\nNot sure`}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Poster Upload & Auto-Poster Theme */}
          <div className="rounded-xl border p-3.5 space-y-3 bg-muted/20">
            <div className="flex items-center justify-between gap-2">
              <Label className="font-bold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-teal-600" />
                Printable Window Poster &amp; QR Code
              </Label>
              <Badge variant="secondary" className="text-[10px]">
                Auto A4 QR Poster Always Included
              </Badge>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 items-center">
              <div className="space-y-1.5">
                <Label htmlFor="poster-upload" className="text-[11px] font-semibold">
                  Upload Official Poster Image (Optional JPG/PNG)
                </Label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="poster-upload"
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                  >
                    <Upload className="h-3.5 w-3.5 text-teal-600" />
                    {posterImageUrl ? 'Replace Poster' : 'Upload Poster'}
                  </label>
                  <input
                    id="poster-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePosterUpload}
                  />
                  {posterImageUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-rose-600"
                      onClick={() => {
                        setPosterImageUrl('');
                        setPosterFileName('');
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                {posterFileName && (
                  <p className="text-[11px] text-emerald-700 font-medium truncate">
                    Attached: {posterFileName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold">Auto-Poster Colour Theme</Label>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: 'teal', bg: 'bg-teal-600' },
                      { id: 'indigo', bg: 'bg-indigo-600' },
                      { id: 'emerald', bg: 'bg-emerald-600' },
                      { id: 'amber', bg: 'bg-amber-500' },
                      { id: 'rose', bg: 'bg-rose-600' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPosterAccentColor(t.id)}
                      className={`w-7 h-7 rounded-full ${t.bg} transition-transform ${
                        posterAccentColor === t.id
                          ? 'ring-2 ring-offset-2 ring-foreground scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      aria-label={t.id}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t">
              <Label htmlFor="survey-anon" className="text-xs font-semibold">
                Mark responses as Anonymous
              </Label>
              <Switch id="survey-anon" checked={isAnonymous} onCheckedChange={setIsAnonymous} />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold gap-1.5"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {autoApproves ? 'Publish Survey' : 'Submit for Leader Approval'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
