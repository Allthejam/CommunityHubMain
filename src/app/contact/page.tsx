'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  LifeBuoy,
  Loader2,
  Mail,
  Phone,
  Scale,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';

import { Logo } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { createPublicContactReportAction } from '@/lib/actions/reportActions';
import { uploadImageAction } from '@/lib/actions/storageActions';

const CONTACT_CATEGORIES = [
  {
    value: 'Community Leadership / Council Claim',
    label: 'Community Leadership / Community Council Claim',
    isClaim: true,
  },
  {
    value: 'Complaint About a Community Leader',
    label: 'Complaint or Governance Concern About a Community Leader',
    isClaim: true,
  },
  {
    value: 'General Platform Enquiry',
    label: 'General Platform Enquiry',
    isClaim: false,
  },
  {
    value: 'Account or Login Support',
    label: 'Account Recovery or Login Support',
    isClaim: false,
  },
  {
    value: 'Safety, Legal or Data Concern',
    label: 'Safety, Conduct or Legal Concern',
    isClaim: false,
  },
  {
    value: 'Business or Partnership Enquiry',
    label: 'Local Business or Regional Partnership Enquiry',
    isClaim: false,
  },
];

type CommunityOption = {
  id: string;
  name: string;
  county?: string;
};

function ContactFormInner() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile } = useDoc<any>(userProfileRef);

  const initialType = searchParams.get('type');
  const [category, setCategory] = React.useState<string>(
    initialType === 'leadership_claim'
      ? 'Community Leadership / Council Claim'
      : 'General Platform Enquiry'
  );
  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [subject, setSubject] = React.useState('');
  const [description, setDescription] = React.useState('');

  // Leadership / Council / Governance claim fields (no restricted email domain required)
  const [communities, setCommunities] = React.useState<CommunityOption[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = React.useState<string>('');
  const [customCommunityName, setCustomCommunityName] = React.useState<string>('');
  const [organisationName, setOrganisationName] = React.useState<string>('');
  const [organisationRole, setOrganisationRole] = React.useState<string>('');
  const [verificationReference, setVerificationReference] = React.useState<string>('');

  const [evidenceImages, setEvidenceImages] = React.useState<string[]>([]);
  const [isUploading, setIsUploading] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submittedRef, setSubmittedRef] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Pre-fill from logged-in user if available
  React.useEffect(() => {
    if (userProfile?.name && !fullName) {
      setFullName(userProfile.name);
    }
    if ((userProfile?.email || user?.email) && !email) {
      setEmail(userProfile?.email || user?.email || '');
    }
  }, [userProfile, user, fullName, email]);

  // Load live communities for target community selection
  React.useEffect(() => {
    if (!db) return;
    let active = true;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'communities'), orderBy('name', 'asc')));
        if (!active) return;
        const list: CommunityOption[] = [];
        snap.forEach((d) => {
          const data = d.data() || {};
          if (data.name) {
            list.push({
              id: d.id,
              name: data.name,
              county: data.county || data.region || '',
            });
          }
        });
        setCommunities(list);
      } catch (err) {
        console.warn('Could not load communities list on contact page:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [db]);

  const isClaimCategory = React.useMemo(() => {
    return (
      category === 'Community Leadership / Council Claim' ||
      category === 'Complaint About a Community Leader'
    );
  }, [category]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (evidenceImages.length >= 2) {
      toast({
        title: 'Maximum 2 Attachments',
        description: 'You can attach up to 2 supporting images or screenshots here.',
        variant: 'destructive',
      });
      return;
    }

    if (file.size > 6 * 1024 * 1024) {
      toast({
        title: 'File Too Large',
        description: 'Each image must be under 6 MB.',
        variant: 'destructive',
      });
      return;
    }

    setIsUploading(true);
    try {
      const dataUrl: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '');
      const storagePath = `reports/platform/contact_${Date.now()}_${cleanName}`;
      let finalUrl = dataUrl;
      try {
        const res = await uploadImageAction({ base64Data: dataUrl, path: storagePath });
        if (res.success && res.url) {
          finalUrl = res.url;
        }
      } catch {
        // Keep dataUrl if upload action falls back
      }

      setEvidenceImages((prev) => [...prev, finalUrl].slice(0, 2));
    } catch (err: any) {
      toast({
        title: 'Upload Failed',
        description: err?.message || 'Could not attach image.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const removeEvidenceImage = (idx: number) => {
    setEvidenceImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedDesc = description.trim();

    if (!trimmedName || !trimmedEmail || !trimmedEmail.includes('@')) {
      toast({
        title: 'Contact Details Required',
        description: 'Please enter your full name and a valid email address (Outlook, Gmail, Yahoo, etc. are all welcome).',
        variant: 'destructive',
      });
      return;
    }

    const matchedComm = communities.find((c) => c.id === selectedCommunityId);
    const resolvedCommId =
      selectedCommunityId && selectedCommunityId !== '__other__' ? selectedCommunityId : null;
    const resolvedCommName =
      selectedCommunityId === '__other__'
        ? customCommunityName.trim()
        : matchedComm?.name || customCommunityName.trim();

    if (isClaimCategory && !resolvedCommName) {
      toast({
        title: 'Target Community Required',
        description: 'Please select or enter the community this leadership claim or concern relates to.',
        variant: 'destructive',
      });
      return;
    }

    if (!trimmedDesc) {
      toast({
        title: 'Details Required',
        description: 'Please explain your enquiry, claim, or supporting background in the message box.',
        variant: 'destructive',
      });
      return;
    }

    const autoSubject =
      subject.trim() ||
      (isClaimCategory
        ? `[Leadership Claim] ${resolvedCommName} — ${organisationName.trim() || trimmedName}`
        : `${category} — ${trimmedName}`);

    const structuredHeaderLines: string[] = [];
    if (isClaimCategory) {
      structuredHeaderLines.push('=== COMMUNITY LEADERSHIP / GOVERNANCE SUBMISSION ===');
      structuredHeaderLines.push(`Target Community: ${resolvedCommName}${resolvedCommId ? ` (ID: ${resolvedCommId})` : ''}`);
      if (organisationName.trim() || organisationRole.trim()) {
        structuredHeaderLines.push(
          `Organisation / Role Credentials: ${[organisationRole.trim(), organisationName.trim()].filter(Boolean).join(' — ')}`
        );
      }
      if (verificationReference.trim()) {
        structuredHeaderLines.push(`Verification Reference / Links: ${verificationReference.trim()}`);
      }
    }
    structuredHeaderLines.push(`Sender Name: ${trimmedName}`);
    structuredHeaderLines.push(`Contact Email: ${trimmedEmail}`);
    if (phone.trim()) {
      structuredHeaderLines.push(`Contact Phone: ${phone.trim()}`);
    }
    structuredHeaderLines.push('----------------------------------------------------');
    const formattedDescription = `${structuredHeaderLines.join('\n')}\n\n${trimmedDesc}`;

    const combinedCredentials = [organisationRole.trim(), organisationName.trim()]
      .filter(Boolean)
      .join(' — ');

    setIsSubmitting(true);
    try {
      const serverRes = await createPublicContactReportAction({
        userId: user?.uid || 'public_contact',
        userName: trimmedName,
        claimantEmail: trimmedEmail,
        claimantPhone: phone.trim() || undefined,
        category,
        subject: autoSubject,
        description: formattedDescription,
        rawStatement: trimmedDesc,
        severity: isClaimCategory ? 'Severe' : 'Moderate',
        isLeadershipClaim: isClaimCategory,
        targetCommunityId: resolvedCommId,
        targetCommunityName: resolvedCommName || undefined,
        organisationName: organisationName.trim() || undefined,
        organisationRole: organisationRole.trim() || undefined,
        organisationCredentials: combinedCredentials || undefined,
        verificationReference: verificationReference.trim() || undefined,
        images: evidenceImages,
      });

      if (serverRes.success) {
        setSubmittedRef(serverRes.reportId || `REF-${Date.now().toString().slice(-6)}`);
        toast({
          title: 'Submission Received',
          description: isClaimCategory
            ? 'Your leadership / governance submission has been logged for Administrative & Legal Investigator review.'
            : 'Thank you — our platform team has received your message.',
        });
        setIsSubmitting(false);
        return;
      }
      throw new Error(serverRes.error || 'Server action unavailable');
    } catch (err) {
      // Client Firestore fallback so submissions never fail
      try {
        if (!db) throw err;
        const now = Timestamp.now();
        const docRef = await addDoc(collection(db, 'platform_reports'), {
          subject: autoSubject,
          description: formattedDescription,
          rawStatement: trimmedDesc,
          category: category.toLowerCase(),
          categoryLabel: category,
          severity: isClaimCategory ? 'Severe' : 'Moderate',
          status: 'New',
          reporterId: user?.uid || 'public_contact',
          reporterName: trimmedName,
          contactPreference: 'email',
          contactDetail: trimmedEmail,
          claimantEmail: trimmedEmail,
          claimantPhone: phone.trim() || null,
          isLeadershipClaim: isClaimCategory,
          targetCommunityId: resolvedCommId,
          targetCommunityName: resolvedCommName || null,
          communityId: resolvedCommId,
          organisationName: organisationName.trim() || null,
          organisationRole: organisationRole.trim() || null,
          organisationCredentials: combinedCredentials || null,
          verificationReference: verificationReference.trim() || null,
          image: evidenceImages[0] || null,
          images: evidenceImages,
          sourceChannel: 'contact_form',
          createdAt: serverTimestamp(),
          reportedAt: now,
          updatedAt: serverTimestamp(),
        });
        setSubmittedRef(docRef.id.slice(0, 8).toUpperCase());
        toast({
          title: 'Submission Received',
          description: 'Your message has been logged with Platform Administration.',
        });
      } catch (fallbackErr: any) {
        toast({
          title: 'Submission Failed',
          description: fallbackErr?.message || 'Unable to submit message right now.',
          variant: 'destructive',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background via-muted/20 to-background py-12 px-4">
        <div className="max-w-xl mx-auto">
          <Card className="border-2 border-emerald-500/30 shadow-xl">
            <CardHeader className="text-center pb-3">
              <div className="mx-auto mb-3 h-14 w-14 rounded-full bg-emerald-500/15 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <CardTitle className="text-2xl font-black">Submission Logged</CardTitle>
              <CardDescription className="text-sm pt-1">
                Reference ID:{' '}
                <span className="font-mono font-bold text-foreground bg-muted px-2 py-0.5 rounded">
                  {submittedRef}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground text-center">
              {isClaimCategory ? (
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4 text-left space-y-2 text-foreground/90">
                  <div className="flex items-center gap-2 font-bold text-indigo-700 dark:text-indigo-300 text-xs uppercase tracking-wider">
                    <Scale className="h-4 w-4" />
                    What Happens Next (3-Step Governance Review)
                  </div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs leading-relaxed">
                    <li>
                      <strong>Step 1 — Initial Admin Triage:</strong> Platform Administration reviews your submission to confirm it relates to an active or claimed community hub.
                    </li>
                    <li>
                      <strong>Step 2 — Handover to Legal Investigator:</strong> Validated claims are escalated into a dedicated internal Case Ticket assigned to a Platform Investigator.
                    </li>
                    <li>
                      <strong>Step 3 — Credential Verification &amp; Outcome:</strong> Your assigned Investigator will contact you directly via <strong>{email}</strong>{phone ? ` or ${phone}` : ''} to verify your community role/evidence and advise on Co-Governance or Leadership Handover.
                    </li>
                  </ol>
                </div>
              ) : (
                <p>
                  Thank you for contacting My Community Hub. Our team has received your enquiry and will respond via <strong>{email}</strong>.
                </p>
              )}
            </CardContent>
            <CardFooter className="flex flex-wrap justify-center gap-3 pt-2">
              <Button variant="outline" onClick={() => setSubmittedRef(null)}>
                Send Another Enquiry
              </Button>
              <Button asChild>
                <Link href={user ? '/home' : '/'}>
                  {user ? 'Return to Home Hub' : 'Return to Front Page'}
                </Link>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-muted/20 to-background py-8 sm:py-12 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm" className="gap-1.5">
            <Link href={user ? '/home' : '/'}>
              <ArrowLeft className="h-4 w-4" />
              {user ? 'Back to Hub' : 'Back to Sign In'}
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Logo className="h-6 w-6 text-primary" />
            <span className="font-bold text-sm">My Community Hub</span>
          </div>
        </div>

        {/* Hero Banner */}
        <div className="rounded-2xl border bg-gradient-to-r from-sky-500/10 via-indigo-500/10 to-emerald-500/10 p-6 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <LifeBuoy className="h-4 w-4" />
            Official Contact, Support &amp; Community Governance Desk
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Contact Us &amp; Leadership Claims
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Reach Platform Administration for general support, account help, or to submit an official{' '}
            <strong>Community Council / Community Leadership claim or governance concern</strong>. No account login or special email domain is required—personal Outlook, Gmail, Yahoo, or organisation emails are all accepted and verified personally by our Legal &amp; Investigations team.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <Card className="shadow-lg border-t-4 border-t-primary">
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Mail className="h-5 w-5 text-primary" />
                Submit Your Enquiry or Claim
              </CardTitle>
              <CardDescription>
                Select the topic below so your submission goes directly to the right team.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Enquiry Type */}
              <div className="space-y-2">
                <Label htmlFor="contact-category">Topic / Enquiry Type *</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger id="contact-category">
                    <SelectValue placeholder="Choose topic..." />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTACT_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Contact Person Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="contact-name" className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                    Your Full Name *
                  </Label>
                  <Input
                    id="contact-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Jane MacLeod"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact-email" className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    Your Email Address *
                  </Label>
                  <Input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Any email (Outlook, Gmail, Yahoo, etc.)"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="contact-phone" className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                    Telephone Number (Recommended for Investigator Call-Back)
                  </Label>
                  <Input
                    id="contact-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g., 07700 900123"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact-subject">Subject Summary (Optional)</Label>
                  <Input
                    id="contact-subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      isClaimCategory
                        ? 'e.g., Official Community Council Leadership Claim'
                        : 'Brief summary of your message'
                    }
                  />
                </div>
              </div>

              {/* Dedicated Leadership / Council Claim Panel */}
              {isClaimCategory && (
                <div className="rounded-xl border-2 border-indigo-500/30 bg-indigo-500/5 p-4 sm:p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-sm">
                        <Scale className="h-4 w-4" />
                        Community Governance &amp; Organisation Credentials
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Provide the community name and your local credentials so our assigned Investigator can verify your claim. Personal email addresses (Outlook, Gmail, Yahoo, etc.) are completely fine.
                      </p>
                    </div>
                    <Badge variant="outline" className="border-indigo-500/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                      Investigator Verified
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="target-community" className="flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-indigo-500" />
                        Target Community Hub *
                      </Label>
                      <Select value={selectedCommunityId} onValueChange={setSelectedCommunityId}>
                        <SelectTrigger id="target-community" className="bg-background">
                          <SelectValue placeholder="Select community hub..." />
                        </SelectTrigger>
                        <SelectContent>
                          {communities.map((comm) => (
                            <SelectItem key={comm.id} value={comm.id}>
                              {comm.name}
                              {comm.county ? ` (${comm.county})` : ''}
                            </SelectItem>
                          ))}
                          <SelectItem value="__other__">Other / Not Listed Above</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {(selectedCommunityId === '__other__' || communities.length === 0) && (
                      <div className="space-y-2">
                        <Label htmlFor="custom-community">Enter Town / Village Name *</Label>
                        <Input
                          id="custom-community"
                          value={customCommunityName}
                          onChange={(e) => setCustomCommunityName(e.target.value)}
                          placeholder="e.g., Kilmacolm"
                          className="bg-background"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="org-name">Organisation / Council / Group Name</Label>
                      <Input
                        id="org-name"
                        value={organisationName}
                        onChange={(e) => setOrganisationName(e.target.value)}
                        placeholder="e.g., Bridge of Weir Community Council"
                        className="bg-background"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="org-role">Your Position / Capacity</Label>
                      <Input
                        id="org-role"
                        value={organisationRole}
                        onChange={(e) => setOrganisationRole(e.target.value)}
                        placeholder="e.g., Chairperson, Secretary, Councillor, Resident Lead"
                        className="bg-background"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="verification-ref">
                      Supporting Verification Links or Referee Details (Optional)
                    </Label>
                    <Input
                      id="verification-ref"
                      value={verificationReference}
                      onChange={(e) => setVerificationReference(e.target.value)}
                      placeholder="e.g., Link to published council minutes, community website/Facebook page, charity reg #, or fellow office-bearer contact"
                      className="bg-background"
                    />
                  </div>
                </div>
              )}

              {/* Message / Statement */}
              <div className="space-y-2">
                <Label htmlFor="contact-description" className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                  {isClaimCategory
                    ? 'Full Statement & Grounds for Leadership Claim / Review *'
                    : 'Your Message *'}
                </Label>
                <Textarea
                  id="contact-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isClaimCategory
                      ? 'Please outline your role in the community, any concerns regarding how the hub is currently managed (or if you wish to request Community Council Co-Governance or full Leadership handover), and any facts our Investigator should check...'
                      : 'How can we help you?'
                  }
                  className="min-h-[140px]"
                  required
                />
              </div>

              {/* Supporting Evidence Upload */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs sm:text-sm">
                    Supporting Evidence / Screenshots (Optional — up to 2 images, e.g. meeting minutes, ID/letterhead, screenshots)
                  </Label>
                  <span className="text-xs text-muted-foreground">{evidenceImages.length} / 2</span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {evidenceImages.map((img, idx) => (
                    <div
                      key={idx}
                      className="relative h-24 w-28 rounded-lg border overflow-hidden bg-muted group"
                    >
                      <img
                        src={img}
                        alt={`Supporting evidence ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeEvidenceImage(idx)}
                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                        aria-label="Remove attachment"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  {evidenceImages.length < 2 && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isUploading}
                        onClick={() => fileInputRef.current?.click()}
                        className="gap-1.5"
                      >
                        {isUploading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        Attach Supporting Image
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-xl border bg-muted/40 p-3.5 text-xs text-muted-foreground flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>0% Data Harvesting Guarantee:</strong> Your contact details and supporting documents are used strictly by Platform Administration and our internal Legal &amp; Investigations Desk to handle this enquiry.
                </span>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t bg-muted/20 pt-4">
              <span className="text-xs text-muted-foreground">
                Already signed in? You can also track community issues via{' '}
                <Link href="/report-issue" className="text-primary font-semibold hover:underline">
                  Report an Issue
                </Link>
                .
              </span>
              <Button type="submit" disabled={isSubmitting || isUploading} className="w-full sm:w-auto font-bold px-8">
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isClaimCategory ? 'Submit Official Governance Claim' : 'Send Message'}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </div>
    </div>
  );
}

export default function PublicContactPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ContactFormInner />
    </Suspense>
  );
}
