
"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import {
    Loader2,
    Save,
    ArrowLeft,
    FileText,
    Mail,
    Phone,
    Banknote,
    Linkedin,
    Upload,
    Camera,
    X,
    RefreshCw,
    Building2,
} from "lucide-react"
import { collection, query, where } from "firebase/firestore";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from "@/firebase";
import { doc } from 'firebase/firestore';
import { useToast } from "@/hooks/use-toast";
import { postJobVacancyAction } from "@/lib/actions/jobActions";
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RichTextEditor } from "@/components/rich-text-editor";


type UserBusiness = {
    id: string;
    name: string;
    logoImage: string | null;
};

const jobTypes = [
  "Full Time",
  "Part Time",
  "Remote",
  "Shared",
  "Contract",
  "Self Employed",
  "Other",
];

const payFrequencies = [
  { value: "hourly", label: "per hour" },
  { value: "weekly", label: "per week" },
  { value: "fortnightly", label: "per fortnight" },
  { value: "monthly", label: "per month" },
  { value: "yearly", label: "per year" },
];

export default function CreateVacancyPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const userProfileRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, 'users', user.uid);
  }, [user, db]);
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);
  const { toast } = useToast();
  const router = useRouter();

  const pathname = usePathname();
  const isDemo = (pathname?.startsWith('/demo') ?? false) || (typeof window !== 'undefined' && (
    window.location.pathname.startsWith('/demo') ||
    sessionStorage.getItem('visitedCommunityId') === '9ayHMyZf4SRw2gof1AM9' ||
    sessionStorage.getItem('visitedCommunityId') === 'c_showhome' ||
    sessionStorage.getItem('isDemoMode') === 'true'
  ));
  const demoPrefix = isDemo ? '/demo' : '';

  const communityId = (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId || (isDemo ? '9ayHMyZf4SRw2gof1AM9' : null);

  // State for Job Vacancy Form
  const [vacancyBusinessId, setVacancyBusinessId] = React.useState("");
  const [vacancyOtherBusiness, setVacancyOtherBusiness] = React.useState("");
  const [vacancyJobTitle, setVacancyJobTitle] = React.useState("");
  const [vacancyJobType, setVacancyJobType] = React.useState("");
  const [vacancySalary, setVacancySalary] = React.useState("");
  const [vacancySalaryFrequency, setVacancySalaryFrequency] = React.useState("yearly");
  const [vacancyShortDesc, setVacancyShortDesc] = React.useState("");
  const [vacancyLongDesc, setVacancyLongDesc] = React.useState("");
  const [vacancyWebsite, setVacancyWebsite] = React.useState("");
  const [applicationEmail, setApplicationEmail] = React.useState("");
  const [applicationPhone, setApplicationPhone] = React.useState("");
  const [indeedApplyUrl, setIndeedApplyUrl] = React.useState("");
  const [linkedinApplyUrl, setLinkedinApplyUrl] = React.useState("");
  const [isSubmittingVacancy, setIsSubmittingVacancy] = React.useState(false);
  
  // Image handling
  const [customLogo, setCustomLogo] = React.useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = React.useState(false);
  const [hasCameraPermission, setHasCameraPermission] = React.useState<boolean | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('environment');
  const [videoDevices, setVideoDevices] = React.useState<MediaDeviceInfo[]>([]);
  const streamRef = React.useRef<MediaStream | null>(null);

  const userBusinessesQuery = useMemoFirebase(() => {
    if (isDemo || !user?.uid || !db) return null;
    return query(collection(db, "businesses"), where("ownerId", "==", user.uid));
  }, [user?.uid, db, isDemo]);

  const { data: rawUserBusinesses, isLoading: businessesLoading } = useCollection<any>(userBusinessesQuery);

  const userBusinesses: UserBusiness[] = React.useMemo(() => {
    if (isDemo || communityId === '9ayHMyZf4SRw2gof1AM9' || communityId === 'c_showhome') {
      return [
        { id: 'biz-demo-1', name: 'Oakridge Artisan Butchery & Deli', logoImage: null },
        { id: 'biz-demo-2', name: 'Oakridge River Outfitting & Co.', logoImage: null },
        { id: 'biz-demo-3', name: 'Oakridge Valley Bakery & Cafe', logoImage: null },
      ];
    }
    if (rawUserBusinesses && rawUserBusinesses.length > 0) {
      const showhomeBusinessIds = [
        '4JEyCP1QfliPiAdLMYHh', '7HunaK6lYoIResdKP0rs', 'Bloc1jCpQqFa9Onfnyds', 
        'Qa9aGZlJrGd10XaXAgUt', 'U1iCRurpH42tDEdh6vYb', 'akB9XWJxQem8Y7mXTDmS', 
        'dq5zDrKym7g33eab9leb', 'rzSw06P8ABzUmUjYI8fR'
      ];
      return rawUserBusinesses
        .filter((doc: any) => {
          if (showhomeBusinessIds.includes(doc.id)) return false;
          const bizCommId = doc.primaryCommunityId || doc.communityId;
          if (bizCommId === 'c_showhome' || bizCommId === '9ayHMyZf4SRw2gof1AM9') return false;
          return Boolean(doc.businessName || doc.name);
        })
        .map((doc: any) => ({
          id: doc.id,
          name: doc.businessName || doc.name,
          logoImage: doc.logoImage || null,
        }));
    }
    return [];
  }, [isDemo, communityId, rawUserBusinesses]);

  // If the user doesn't have any linked business listings, default the selector to 'other'
  // so the Employer Name input is immediately open and obvious.
  React.useEffect(() => {
    if (!businessesLoading && userBusinesses.length === 0 && !vacancyBusinessId) {
      setVacancyBusinessId('other');
    }
  }, [businessesLoading, userBusinesses.length, vacancyBusinessId]);

  React.useEffect(() => {
    const getCameraStream = async () => {
        if (isCameraOpen) {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }

            const constraints: MediaStreamConstraints = {
                video: { facingMode }
            };

            try {
                const stream = await navigator.mediaDevices.getUserMedia(constraints);
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
                streamRef.current = stream;
                setHasCameraPermission(true);

                const devices = await navigator.mediaDevices.enumerateDevices();
                setVideoDevices(devices.filter(d => d.kind === 'videoinput'));

            } catch (error) {
                console.error("Error accessing camera:", error);
                setHasCameraPermission(false);
                setIsCameraOpen(false);
                toast({
                    variant: "destructive",
                    title: "Camera Access Error",
                    description: "Could not access the specified camera. Please check permissions."
                });
            }
        } else {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }
        }
    };

    getCameraStream();

    return () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
        }
    };
  }, [isCameraOpen, facingMode, toast]);

  const handleSwitchCamera = () => {
    setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const maxDim = 800;
        let width = video.videoWidth || 640;
        let height = video.videoHeight || 480;
        if (width > maxDim || height > maxDim) {
            if (width >= height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
            } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
            }
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d')?.drawImage(video, 0, 0, width, height);
        setCustomLogo(canvas.toDataURL('image/jpeg', 0.82));
        setIsCameraOpen(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
        const reader = new FileReader();
        reader.onloadend = () => {
            const dataUrl = reader.result as string;
            const img = new window.Image();
            img.onerror = () => setCustomLogo(dataUrl);
            img.onload = () => {
                try {
                    const maxDim = 800;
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
                    setCustomLogo(ctx ? (ctx.drawImage(img, 0, 0, width, height), canvas.toDataURL('image/jpeg', 0.82)) : dataUrl);
                } catch {
                    setCustomLogo(dataUrl);
                }
            };
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
    }
  };
  
  const handlePostVacancy = async () => {
    const effectiveCommunityId =
      (typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) ||
      (userProfile as any)?.impersonating?.communityId ||
      userProfile?.primaryHomeCommunityId ||
      userProfile?.homeCommunityId ||
      userProfile?.communityId ||
      (isDemo ? '9ayHMyZf4SRw2gof1AM9' : 'N3SarfGXPLxBI7XcsinX');
    const effectiveUserId = user?.uid || (isDemo ? 'demo-personal' : null);

    if (!effectiveUserId || !effectiveCommunityId) {
        toast({ title: "Sign In Required", description: "You must be logged in to post a vacancy.", variant: "destructive" });
        return;
    }

    const isOtherBusiness = vacancyBusinessId === 'other' || !vacancyBusinessId;
    const selectedBusiness = userBusinesses.find(b => b.id === vacancyBusinessId);
    const companyName = (isOtherBusiness ? (vacancyOtherBusiness.trim() || 'Local Community Employer') : selectedBusiness?.name)?.trim();
    const companyLogo = (isOtherBusiness ? customLogo : selectedBusiness?.logoImage) || null;
    const plainLongDesc = (vacancyLongDesc || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();

    if (!vacancyJobTitle.trim()) {
        toast({ title: "Job Title Required", description: "Please enter a job title for this vacancy.", variant: "destructive" });
        return;
    }
    if (!companyName) {
        toast({ title: "Employer Name Required", description: "Please select a business or enter an employer name.", variant: "destructive" });
        return;
    }
    if (!vacancyShortDesc.trim()) {
        toast({ title: "Short Description Required", description: "Please enter a brief summary for the job board listing.", variant: "destructive" });
        return;
    }
    const finalFullDesc = plainLongDesc ? vacancyLongDesc : `<p>${vacancyShortDesc.trim()}</p>`;
    
    setIsSubmittingVacancy(true);
    try {
      const formattedSalary = vacancySalary ? `£${vacancySalary} ${payFrequencies.find(f => f.value === vacancySalaryFrequency)?.label || 'per year'}` : "Not specified";

      const result = await postJobVacancyAction({
          title: vacancyJobTitle.trim(),
          company: companyName,
          companyLogo: companyLogo,
          businessId: isOtherBusiness ? null : vacancyBusinessId,
          jobType: vacancyJobType || 'Full Time',
          salary: formattedSalary,
          shortDescription: vacancyShortDesc.trim(),
          fullDescription: finalFullDesc,
          website: vacancyWebsite.trim(),
          applicationEmail: applicationEmail.trim(),
          applicationPhone: applicationPhone.trim(),
          indeedApplyUrl: indeedApplyUrl.trim(),
          linkedinApplyUrl: linkedinApplyUrl.trim(),
          communityId: effectiveCommunityId,
          ownerId: effectiveUserId,
      });

      if (result.success) {
          if (isDemo && typeof window !== 'undefined') {
              const localKey = `demo_jobs_${effectiveCommunityId}`;
              const existing = JSON.parse(sessionStorage.getItem(localKey) || '[]');
              const newJob = {
                  id: `demo-job-${Date.now()}`,
                  title: vacancyJobTitle.trim(),
                  company: companyName,
                  companyLogo: companyLogo,
                  businessId: isOtherBusiness ? null : vacancyBusinessId,
                  jobType: vacancyJobType || 'Full Time',
                  salary: formattedSalary,
                  shortDescription: vacancyShortDesc.trim(),
                  fullDescription: finalFullDesc,
                  website: vacancyWebsite.trim(),
                  applicationEmail: applicationEmail.trim(),
                  applicationPhone: applicationPhone.trim(),
                  indeedApplyUrl: indeedApplyUrl.trim(),
                  linkedinApplyUrl: linkedinApplyUrl.trim(),
                  communityId: effectiveCommunityId,
                  ownerId: effectiveUserId,
                  createdAt: new Date().toISOString(),
                  expiresAt: new Date(Date.now() + 28 * 86400000).toISOString(),
              };
              sessionStorage.setItem(localKey, JSON.stringify([newJob, ...existing]));
              window.dispatchEvent(new CustomEvent('demo_jobs_updated'));
          }
          toast({ title: "Success", description: "Your job vacancy has been posted." });
          router.push(`${demoPrefix}/jobs`);
      } else {
          toast({ title: "Error", description: result.error || "Could not post job vacancy.", variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err?.message || "Could not post job vacancy.", variant: "destructive" });
    } finally {
      setIsSubmittingVacancy(false);
    }
  };
  
    return (
        <div className="space-y-8 max-w-4xl mx-auto py-8">
             <div>
                <Button asChild variant="ghost" className="mb-4">
                    <Link href={`${demoPrefix}/jobs`}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Job Board
                    </Link>
                </Button>
                <h1 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2"><FileText /> Post a Job Vacancy</h1>
                <p className="text-muted-foreground">
                    Fill in the details below to post a new job listing.
                </p>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle className="text-2xl">Vacancy Details</CardTitle>
                    <CardDescription>
                      Fields marked with an asterisk (*) are required.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="business-profile">
                        Business / Employer Name *
                      </Label>
                      <Select value={vacancyBusinessId} onValueChange={setVacancyBusinessId}>
                        <SelectTrigger id="business-profile">
                          <SelectValue placeholder="Select one of your businesses or 'Other'..." />
                        </SelectTrigger>
                        <SelectContent>
                          {userBusinesses.map((business) => (
                            <SelectItem key={business.id} value={business.id}>
                              {business.name}
                            </SelectItem>
                          ))}
                           <SelectItem value="other">Other (e.g., Private Household)</SelectItem>
                        </SelectContent>
                      </Select>
                       {vacancyBusinessId === 'other' && (
                        <div className="space-y-4 pt-2">
                            <Input
                                id="other-business-name"
                                placeholder="Enter employer name (e.g., Private Household)"
                                value={vacancyOtherBusiness}
                                onChange={(e) => setVacancyOtherBusiness(e.target.value)}
                            />
                            <div className="space-y-2">
                                <Label>Company Logo / Photo</Label>
                                {customLogo ? (
                                    <div className="relative w-32 h-32">
                                        <Image src={customLogo} alt="Logo Preview" fill unoptimized={customLogo.startsWith('data:')} className="rounded-md object-contain border bg-muted" />
                                        <Button 
                                            type="button" 
                                            variant="destructive" 
                                            size="icon" 
                                            className="absolute -top-2 -right-2 h-6 w-6 rounded-full" 
                                            onClick={() => setCustomLogo(null)}
                                        >
                                            <X className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                                        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                                        <Button type="button" variant="outline" size="sm" onClick={() => setIsCameraOpen(true)}><Camera className="mr-2 h-4 w-4" /> Take Picture</Button>
                                    </div>
                                )}
                            </div>
                        </div>
                       )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="job-title">Job Title *</Label>
                            <Input id="job-title" placeholder="e.g., Barista" value={vacancyJobTitle} onChange={(e) => setVacancyJobTitle(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="job-type">Job Type *</Label>
                            <Select value={vacancyJobType} onValueChange={setVacancyJobType}>
                                <SelectTrigger id="job-type">
                                <SelectValue placeholder="Select a job type" />
                                </SelectTrigger>
                                <SelectContent>
                                {jobTypes.map((type) => (
                                    <SelectItem
                                    key={type}
                                    value={type.toLowerCase().replace(" ", "-")}
                                    >
                                    {type}
                                    </SelectItem>
                                ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-4 pt-4 border-t">
                        <Label className="text-base font-semibold flex items-center gap-2">
                            <Banknote className="h-5 w-5" /> Salary / Pay Structure
                        </Label>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="salary-amount">Amount (£)</Label>
                                <Input 
                                    id="salary-amount" 
                                    type="number" 
                                    placeholder="e.g., 30000" 
                                    value={vacancySalary} 
                                    onChange={(e) => setVacancySalary(e.target.value)} 
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="salary-frequency">Frequency</Label>
                                <Select value={vacancySalaryFrequency} onValueChange={setVacancySalaryFrequency}>
                                    <SelectTrigger id="salary-frequency">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {payFrequencies.map((freq) => (
                                            <SelectItem key={freq.value} value={freq.value}>
                                                {freq.label.charAt(0).toUpperCase() + freq.label.slice(1)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="short-description">
                        Short Description (for listing) *
                      </Label>
                      <Textarea
                        id="short-description"
                        placeholder="A brief, 1-2 sentence summary of the role..."
                        maxLength={150}
                        value={vacancyShortDesc}
                        onChange={(e) => setVacancyShortDesc(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="long-description">
                        Full Job Description *
                      </Label>
                      <RichTextEditor
                        value={vacancyLongDesc}
                        onChange={setVacancyLongDesc}
                        placeholder="Provide full details about the job, responsibilities, and requirements..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="website-link">
                        Company Website or Social Media Link
                      </Label>
                      <Input
                        id="website-link"
                        type="url"
                        placeholder="https://example.com/careers"
                        value={vacancyWebsite}
                        onChange={(e) => setVacancyWebsite(e.target.value)}
                      />
                    </div>
                    <div className="space-y-4 pt-4 border-t">
                        <Label className="font-semibold text-base">Application Methods</Label>
                         <div className="grid gap-2">
                            <Label htmlFor="application-email">Application Email (for CVs)</Label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input id="application-email" type="email" placeholder="hr@example.com" value={applicationEmail} onChange={e => setApplicationEmail(e.target.value)} className="pl-10" />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="application-phone">Application Phone Number</Label>
                             <div className="relative">
                                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input id="application-phone" type="tel" placeholder="01234 567890" value={applicationPhone} onChange={e => setApplicationPhone(e.target.value)} className="pl-10" />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="linkedin-url">LinkedIn Application URL</Label>
                            <div className="relative">
                                <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input id="linkedin-url" type="url" placeholder="https://www.linkedin.com/jobs/view/..." value={linkedinApplyUrl} onChange={e => setLinkedinApplyUrl(e.target.value)} className="pl-10"/>
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="indeed-url">Indeed Application URL</Label>
                            <div className="relative">
                                <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M15.84 6.204a2.23 2.23 0 0 0-3.15.019l-.03.03v-3.03h-2.1v9.6h2.1v-4.71c0-1.29.98-2.34 2.24-2.34a2.27 2.27 0 0 1 2.26 2.25v4.8h2.1v-4.93c0-2.4-1.92-4.62-4.42-4.62zM3.48 3.424c-1.08 0-1.92.84-1.92 1.92s.84 1.92 1.92 1.92c1.14 0 1.92-.84 1.92-1.92s-.78-1.92-1.92-1.92zm1.08 16.536h-2.1V9.244h2.1v10.716z"/></svg>
                                <Input id="indeed-url" type="url" placeholder="https://www.indeed.com/job/..." value={indeedApplyUrl} onChange={e => setIndeedApplyUrl(e.target.value)} className="pl-10"/>
                            </div>
                        </div>
                    </div>
                </CardContent>
                <CardFooter>
                    <Button onClick={handlePostVacancy} disabled={isSubmittingVacancy} className="w-full sm:w-auto">
                        {isSubmittingVacancy && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                        Post Job Listing
                    </Button>
                </CardFooter>
            </Card>
             <Dialog open={isCameraOpen} onOpenChange={setIsCameraOpen}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Take a Picture</DialogTitle></DialogHeader>
                    <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />
                    {hasCameraPermission === false && <Alert variant="destructive"><AlertTitle>Camera Access Required</AlertTitle><AlertDescription>Please allow camera access in your browser.</AlertDescription></Alert>}
                    <DialogFooter>
                        <Button onClick={handleCapture} disabled={hasCameraPermission !== true}><Camera className="mr-2" /> Capture</Button>
                        {videoDevices.length > 1 && (
                            <Button variant="outline" onClick={handleSwitchCamera}>
                                <RefreshCw className="mr-2 h-4 w-4" /> Switch Camera
                            </Button>
                        )}
                        <Button variant="outline" onClick={() => setIsCameraOpen(false)}>Cancel</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <canvas ref={canvasRef} className="hidden" />
        </div>
    );
}
