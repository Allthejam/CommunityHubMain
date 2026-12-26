'use client'

import React, { useState, useEffect, useTransition, useCallback } from "react";
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createUserWithEmailAndPassword, sendEmailVerification, signOut } from "firebase/auth";
import { useFirestore, useAuth, useDoc, useMemoFirebase } from "@/firebase";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, User, Building, Crown, HeartHandshake, Globe, MapPin, Loader2, HelpCircle, EyeOff, Eye, Mic, Play, Pause, Briefcase, MailCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { collection, doc, setDoc, addDoc, serverTimestamp, getDoc, writeBatch, query, where, getDocs, limit, FieldValue, increment } from "firebase/firestore";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { checkCommunityLeaderAction } from "@/lib/actions/communityActions";
import { CommunitySelector, type CommunitySelection } from "@/components/community-selector";
import { checkAndCreateMailingListsAction } from "@/lib/actions/userActions";
import { sendLeaderWelcomeEmailAction } from "@/lib/actions/leaderWelcomeEmailActions";
import { claimBusinessAction, getPublicBusinessByIdAction } from "@/lib/actions/publicDirectoryActions";
import { LegalDocumentDisplay } from "@/components/legal-document-display";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from '@/components/ui/skeleton';

type SignUpFormProps = {
  accountType: 'personal' | 'business' | 'leader' | 'enterprise' | 'national' | 'advertiser' | 'regional';
}

const ageRanges = ["Under 18", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
const genders = ["Male", "Female", "Other", "Prefer not to say"];


export default function SignUpForm(props: SignUpFormProps) {
  return (
    <React.Suspense fallback={<div className="space-y-4 py-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>}>
      <SignUpFormInner {...props} />
    </React.Suspense>
  );
}

function SignUpFormInner({ accountType }: SignUpFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("");
  const [ageRange, setAgeRange] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const searchParams = useSearchParams();
  const claimBusinessId = searchParams?.get('claim') || null;
  const prefillCommunityParam = searchParams?.get('community') || searchParams?.get('hub') || null;
  const [prefilledHubBanner, setPrefilledHubBanner] = useState<{
    id: string;
    name: string;
    region?: string;
    state?: string;
    country?: string;
  } | null>(null);
  const prefilledAppliedRef = React.useRef<string | null>(null);
  const [claimingBusiness, setClaimingBusiness] = useState<{
    id: string;
    businessName: string;
    communityId: string;
    communityName: string;
  } | null>(null);
  const [claimCommunityChoice, setClaimCommunityChoice] = useState<'move' | 'keep'>('move');
  const [claimedOnSignup, setClaimedOnSignup] = useState(false);

  useEffect(() => {
    if (!claimBusinessId || accountType !== 'business') return;
    getPublicBusinessByIdAction(claimBusinessId)
      .then((biz) => {
        if (biz && biz.isUnclaimed) {
          setClaimingBusiness({
            id: biz.id,
            businessName: biz.businessName,
            communityId: biz.primaryCommunityId || '',
            communityName: biz.primaryCommunityName || biz.city || 'Original Community',
          });
          setBusinessName((prev) => prev || biz.businessName || '');
        }
      })
      .catch(() => {});
  }, [claimBusinessId, accountType]);
  const [showPassword, setShowPassword] = useState(false);
  
  const [businessName, setBusinessName] = useState("");

  const [communitySelection, setCommunitySelection] = useState<CommunitySelection | null>({
    id: null, country: null, state: null, region: null, community: null,
  });
  
  const [isLocationVerified, setIsLocationVerified] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [showNoLeaderDialog, setShowNoLeaderDialog] = useState(false);
  const [showLeaderExistsDialog, setShowLeaderExistsDialog] = useState(false);
  const [isCheckingLeader, setIsCheckingLeader] = useState(false);
  const [selectedCommunityInfo, setSelectedCommunityInfo] = useState<{id: string; name: string} | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  const [otherStateName, setOtherStateName] = React.useState('');
  const [otherRegionName, setOtherRegionName] = React.useState('');
  const [otherCommunityName, setOtherCommunityName] = React.useState('');

  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const router = useRouter();
  const { toast } = useToast();
  const auth = useAuth();
  const db = useFirestore();

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !db) {
        toast({
            title: "Initialization Error",
            description: "Services are not available. Please try again later.",
            variant: "destructive",
        });
        return;
    }
    if (password !== confirmPassword) {
      toast({
        title: "Passwords do not match",
        description: "Please check your passwords and try again.",
        variant: "destructive",
      });
      return;
    }
    if (!agreedToTerms) {
      toast({
        title: "Terms and Conditions",
        description: "You must agree to the terms and conditions to sign up.",
        variant: "destructive",
      });
      return;
    }
    if (accountType === 'leader' && ageRange === 'Under 18') {
        toast({
            title: "Age Requirement Not Met",
            description: "You must be 18 or older to register as a Community Leader.",
            variant: "destructive",
        });
        return;
    }

    startTransition(async () => {
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // CRITICAL: Send verification email immediately after user creation
        await sendEmailVerification(user);

        const { country, state, region, community } = communitySelection || {};
        
        const batch = writeBatch(db);
        
        let finalCountryId = country;
        let finalStateId = state;
        let finalRegionId = region;
        let finalCommunityId = community;
        
        let finalCountryName: string | null = null;
        let finalStateName: string | null = null;
        let finalRegionName: string | null = null;
        let finalCommunityName: string | null = null;
        
        const getDocName = async (collectionName: string, docId: string) => {
            const docRef = doc(db, collectionName, docId);
            const docSnap = await getDoc(docRef);
            return docSnap.exists() ? docSnap.data().name : null;
        };

        const requiresCommunity = accountType && !['advertiser', 'national', 'regional'].includes(accountType);

        if (requiresCommunity) {
            const countryNameRes = country ? await getDocName('locations', country) : null;
            if (!countryNameRes) throw new Error("Country selection is required.");
            finalCountryName = countryNameRes;

            const isCreatingNewState = state === 'new';
            const isCreatingNewRegion = region === 'new';
            const isCreatingNewCommunity = community === 'other';

            const isNewLeader = accountType === 'leader';
            const newCommunityLeaderCount = isNewLeader ? 1 : 0;
            const newCommunityMemberCount = isNewLeader ? 1 : 0;

            if (isCreatingNewState) {
                if (!otherStateName || !otherRegionName || !otherCommunityName) throw new Error("New state, region, and community names are all required.");
                finalStateName = otherStateName;
                finalRegionName = otherRegionName;
                finalCommunityName = otherCommunityName;

                const newStateRef = doc(collection(db, "locations"));
                batch.set(newStateRef, { name: finalStateName, type: 'state', parent: finalCountryId });
                finalStateId = newStateRef.id;

                const newRegionRef = doc(collection(db, "locations"));
                batch.set(newRegionRef, { name: finalRegionName, type: 'region', parent: finalStateId });
                finalRegionId = newRegionRef.id;

                const newCommunityRef = doc(collection(db, "communities"));
                batch.set(newCommunityRef, { name: finalCommunityName, country: finalCountryName, state: finalStateName, region: finalRegionName, countryId: finalCountryId, stateId: finalStateId, regionId: finalRegionId, createdAt: serverTimestamp(), status: 'pending', type: 'geographic', visibility: 'public', profileId: newCommunityRef.id, leaderCount: newCommunityLeaderCount, memberCount: newCommunityMemberCount, revenueShare: 70 });
                finalCommunityId = newCommunityRef.id;
            } else {
                if (!state) throw new Error("State selection is required.");
                finalStateName = await getDocName('locations', state);

                if (isCreatingNewRegion) {
                    if (!otherRegionName || !otherCommunityName) throw new Error("New region and community names are required.");
                    finalRegionName = otherRegionName;
                    finalCommunityName = otherCommunityName;

                    const newRegionRef = doc(collection(db, "locations"));
                    batch.set(newRegionRef, { name: finalRegionName, type: 'region', parent: finalStateId });
                    finalRegionId = newRegionRef.id;
                    
                    const newCommunityRef = doc(collection(db, "communities"));
                    batch.set(newCommunityRef, { name: finalCommunityName, country: finalCountryName, state: finalStateName, region: finalRegionName, countryId: finalCountryId, stateId: finalStateId, regionId: finalRegionId, createdAt: serverTimestamp(), status: 'pending', type: 'geographic', visibility: 'public', profileId: newCommunityRef.id, leaderCount: newCommunityLeaderCount, memberCount: newCommunityMemberCount, revenueShare: 70 });
                    finalCommunityId = newCommunityRef.id;
                } else {
                    if (!region) throw new Error("Region selection is required.");
                    finalRegionName = await getDocName('locations', region);

                    if (isCreatingNewCommunity) {
                        if (!otherCommunityName) throw new Error("New community name is required.");
                        finalCommunityName = otherCommunityName;
                        
                        const newCommunityRef = doc(collection(db, "communities"));
                        batch.set(newCommunityRef, { name: finalCommunityName, country: finalCountryName, state: finalStateName, region: finalRegionName, countryId: finalCountryId, stateId: finalStateId, regionId: finalRegionId, createdAt: serverTimestamp(), status: 'pending', type: 'geographic', visibility: 'public', profileId: newCommunityRef.id, leaderCount: newCommunityLeaderCount, memberCount: newCommunityMemberCount, revenueShare: 70 });
                        finalCommunityId = newCommunityRef.id;
                    } else {
                        if (!community) throw new Error("Community selection is required.");
                        finalCommunityName = await getDocName('communities', community);
                        const communityRef = doc(db, 'communities', community);
                        const updates: { memberCount: FieldValue; leaderCount?: FieldValue } = {
                            memberCount: increment(1)
                        };
                        if (accountType === 'leader') {
                            updates.leaderCount = increment(1);
                        }
                        batch.update(communityRef, updates);
                    }
                }
            }
        }
        
        const permissions = {
            isLeader: accountType === 'leader',
            isBusinessOwner: accountType === 'business',
            isEnterpriseUser: accountType === 'enterprise',
            isNationalAdvertiser: accountType === 'national' || accountType === 'advertiser',
            isRegionalNetwork: accountType === 'regional',
            isReporter: false,
            hasBroadcastAccess: accountType === 'regional',
            isAdmin: false,
            dashboards: {
                leader: accountType === 'leader',
                business: accountType === 'business',
                enterprise: accountType === 'enterprise',
                national: accountType === 'national' || accountType === 'advertiser',
                regional: accountType === 'regional',
                reporter: false,
                police: false,
                courier: false,
                admin: false,
            }
        };
        
        let finalRole = accountType;
        let finalTitle = accountType ? accountType.charAt(0).toUpperCase() + accountType.slice(1) : "Personal";
        if (accountType === 'leader') {
          finalRole = 'president';
          finalTitle = 'President';
        } else if (accountType === 'regional') {
          finalRole = 'regional_authority';
          finalTitle = 'Regional Authority';
        }

        const userProfileData: any = {
          uid: user.uid,
          name: `${firstName} ${lastName}`,
          firstName,
          lastName,
          email: user.email,
          role: finalRole,
          title: finalTitle,
          accountType: accountType,
          permissions,
          businessName: ['business', 'advertiser', 'enterprise', 'national', 'regional'].includes(accountType!) ? businessName : null,
          organizationName: accountType === 'regional' ? businessName : null,
          gender: ['advertiser', 'national', 'regional'].includes(accountType!) ? null : gender,
          ageRange: ['advertiser', 'national', 'regional'].includes(accountType!) ? null : ageRange,
          homeCommunityId: finalCommunityId,
          communityId: finalCommunityId,
          communityName: finalCommunityName,
          country: finalCountryName,
          state: finalStateName,
          region: finalRegionName,
          status: 'active',
          joined: serverTimestamp(),
          memberOf: finalCommunityId ? [finalCommunityId] : [],
          termsAcceptedAt: serverTimestamp(),
        };
        
        if (accountType === 'leader') {
            const trialExpiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
            userProfileData.communityRoles = {
                [finalCommunityId!]: { role: 'president', title: 'President' }
            };
            userProfileData.onboardingCompleted = false;
            userProfileData.onboardingStep = 1;
            userProfileData.onboardingSkipCount = 0;
            userProfileData.leaderTrialStartedAt = serverTimestamp();
            userProfileData.leaderTrialExpiresAt = trialExpiresAt;
            userProfileData.canManageMultipleCommunities = false;
        }

        const userRef = doc(db, "users", user.uid);
        batch.set(userRef, userProfileData);

        await batch.commit();

        try {
            await checkAndCreateMailingListsAction(user.uid);
        } catch (e) {
            console.warn("Mailing list auto-creation failed, but continuing:", e);
        }

        if (accountType === 'leader' && user.email) {
            try {
                await sendLeaderWelcomeEmailAction({
                    userId: user.uid,
                    email: user.email,
                    leaderName: `${firstName} ${lastName}`.trim() || user.email,
                    communityId: finalCommunityId,
                    communityName: finalCommunityName,
                });
            } catch (welcomeErr) {
                console.warn("Leader welcome email dispatch warning:", welcomeErr);
            }
        }

        if (claimBusinessId && accountType === 'business') {
            try {
                const fullName = `${firstName} ${lastName}`.trim() || email;
                const moveToSelected =
                    claimCommunityChoice === 'move' &&
                    Boolean(finalCommunityId) &&
                    finalCommunityId !== claimingBusiness?.communityId;
                const claimRes = await claimBusinessAction({
                    businessId: claimBusinessId,
                    claimantUserId: user.uid,
                    claimantName: fullName,
                    claimantEmail: email,
                    claimantRole: 'Business Owner',
                    targetCommunityId: moveToSelected ? finalCommunityId! : undefined,
                    targetCommunityName: moveToSelected ? finalCommunityName! : undefined,
                });
                if (claimRes.success) {
                    setClaimedOnSignup(true);
                }
            } catch (claimErr) {
                console.warn("Auto-claim during signup failed:", claimErr);
            }
        }

        await signOut(auth);
        setShowSuccessDialog(true);

      } catch (error: any) {
        let errorMessage = 'An unknown error occurred during signup.';
        if (error.code === 'auth/email-already-in-use') {
            errorMessage = 'This email address is already in use by another account.';
        } else if (error.code === 'auth/weak-password') {
            errorMessage = 'The password is too weak. It must be at least 6 characters long.';
        } else if (error.code) {
            errorMessage = error.message;
        } else {
            errorMessage = error.message;
        }
        toast({
          title: "Sign-up Failed",
          description: errorMessage,
          variant: "destructive",
        });
      }
    });
  };
  
  const handleCommunitySelection = useCallback(async (selection: CommunitySelection) => {
    if (!db) return;
    setIsLocationVerified(false);
    setCommunitySelection(selection);
    setShowLeaderExistsDialog(false);
    setSelectedCommunityInfo(null);

    if (selection.community && selection.community !== 'other') {
        const communityDocRef = doc(db, 'communities', selection.community);
        const communitySnap = await getDoc(communityDocRef);

        if (communitySnap.exists()) {
            setIsLocationVerified(true);
            const communityId = communitySnap.id;
            const communityName = communitySnap.data().name;
            setSelectedCommunityInfo({ id: communityId, name: communityName });

            setIsCheckingLeader(true);
            const leaderCheckResult = await checkCommunityLeaderAction(communityId);
            setIsCheckingLeader(false);
            
            if (accountType === 'leader' && leaderCheckResult.hasLeader) {
                setShowLeaderExistsDialog(true);
            } else if (['personal', 'business', 'enterprise'].includes(accountType) && !leaderCheckResult.hasLeader) {
                setShowNoLeaderDialog(true);
            }
        }
    }
  }, [db, accountType]);

  // Auto-prefill Country / State / Region / Community when arriving via QR code (?community=<hubId>)
  useEffect(() => {
    if (!db || !prefillCommunityParam) return;
    if (prefilledAppliedRef.current === prefillCommunityParam) return;
    prefilledAppliedRef.current = prefillCommunityParam;

    (async () => {
      try {
        const commSnap = await getDoc(doc(db, 'communities', prefillCommunityParam));
        if (!commSnap.exists()) return;
        const data = commSnap.data();

        let countryId: string | null = data.countryId || null;
        let stateId: string | null = data.stateId || null;
        let regionId: string | null = data.regionId || null;

        if (!countryId && data.country) {
          const cSnap = await getDocs(
            query(collection(db, 'locations'), where('type', '==', 'country'), where('name', '==', data.country), limit(1))
          );
          if (!cSnap.empty) countryId = cSnap.docs[0].id;
        }
        if (!stateId && countryId && data.state) {
          const sSnap = await getDocs(
            query(
              collection(db, 'locations'),
              where('type', '==', 'state'),
              where('parent', '==', countryId),
              where('name', '==', data.state),
              limit(1)
            )
          );
          if (!sSnap.empty) stateId = sSnap.docs[0].id;
        }
        if (!regionId && stateId && data.region) {
          const rSnap = await getDocs(
            query(
              collection(db, 'locations'),
              where('type', '==', 'region'),
              where('parent', '==', stateId),
              where('name', '==', data.region),
              limit(1)
            )
          );
          if (!rSnap.empty) regionId = rSnap.docs[0].id;
        }

        setPrefilledHubBanner({
          id: commSnap.id,
          name: data.name || 'Community Hub',
          region: data.region,
          state: data.state,
          country: data.country,
        });

        await handleCommunitySelection({
          id: null,
          country: countryId,
          state: stateId,
          region: regionId,
          community: commSnap.id,
        });
      } catch (err) {
        console.warn('Could not auto-prefill community from QR link:', err);
      }
    })();
  }, [db, prefillCommunityParam, handleCommunitySelection]);

  const isSubmitting = isPending;
  const isRegionalAccount = accountType === 'regional';
  const requiresCommunity = accountType && !['advertiser', 'national', 'regional'].includes(accountType);
  const requiresLocation = requiresCommunity || isRegionalAccount;
  const isCreatingNewLocation = communitySelection?.state === 'new' || communitySelection?.region === 'new' || communitySelection?.community === 'other';
  const communitySelectionComplete = !requiresLocation || 
    (isRegionalAccount ? (!!communitySelection?.country && (!!communitySelection?.state || communitySelection?.state === 'new')) : (
      (communitySelection?.community && communitySelection.community !== 'other') ||
      (isCreatingNewLocation && isLocationVerified)
    ));
  
  useEffect(() => {
    if (isCreatingNewLocation && isLocationVerified && ['personal', 'business', 'enterprise'].includes(accountType)) {
        const newCommunityDisplayName = otherCommunityName || otherRegionName || otherStateName;
        setSelectedCommunityInfo({ id: 'new', name: newCommunityDisplayName });
        setShowNoLeaderDialog(true);
    }
  }, [isLocationVerified, isCreatingNewLocation, accountType, otherCommunityName, otherRegionName, otherStateName]);
  
  if (!isClient) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-10 w-full" /></div>
          <div className="space-y-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-10 w-full" /></div>
        </div>
        {['business', 'enterprise', 'national', 'advertiser'].includes(accountType) && (
          <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-10 w-full" /></div>
        )}
        {accountType !== 'national' && accountType !== 'advertiser' && (
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
            <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-10 w-full" /></div>
          </div>
        )}
        <div className="space-y-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-10 w-full" /></div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-10 w-full" /></div>
          <div className="space-y-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-10 w-full" /></div>
        </div>
        {accountType && !['advertiser', 'national'].includes(accountType) && (
          <div className="space-y-4 pt-4 border-t">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-10 w-full" />
          </div>
        )}
        <div className="flex items-center space-x-2 pt-4 border-t"><Skeleton className="h-4 w-4" /><Skeleton className="h-4 w-48" /></div>
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSignUp} className="space-y-6">
        {prefilledHubBanner && (
          <div className="rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-cyan-500/10 p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-600 text-white shrink-0">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Direct Community Hub Invite
              </div>
              <p className="text-sm font-bold text-foreground truncate">
                Joining {prefilledHubBanner.name}
                {prefilledHubBanner.region ? (
                  <span className="font-normal text-muted-foreground">
                    {' '}• {prefilledHubBanner.region}{prefilledHubBanner.state ? `, ${prefilledHubBanner.state}` : ''}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        )}
        {claimingBusiness && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5">
            <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">
              Claiming Unclaimed Listing
            </div>
            <p className="text-sm font-semibold text-foreground">
              {claimingBusiness.businessName}{' '}
              <span className="font-normal text-muted-foreground">
                (currently in {claimingBusiness.communityName})
              </span>
            </p>
            <div className="space-y-1.5 pt-1 text-xs">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="signupClaimCommunityChoice"
                  checked={claimCommunityChoice === 'move'}
                  onChange={() => setClaimCommunityChoice('move')}
                  className="mt-0.5"
                />
                <span>
                  Move this listing to the community I select below (removes it from {claimingBusiness.communityName} if different).
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="signupClaimCommunityChoice"
                  checked={claimCommunityChoice === 'keep'}
                  onChange={() => setClaimCommunityChoice('keep')}
                  className="mt-0.5"
                />
                <span>
                  Keep this listing in <strong>{claimingBusiness.communityName}</strong>.
                </span>
              </label>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
            <Label htmlFor="first-name">First name</Label>
            <Input
                id="first-name"
                placeholder="Max"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
            />
            </div>
            <div className="space-y-2">
            <Label htmlFor="last-name">Last name</Label>
            <Input
                id="last-name"
                placeholder="Robinson"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
            />
            </div>
        </div>
        
        {(accountType === 'business' || accountType === 'enterprise' || accountType === 'national' || accountType === 'advertiser' || accountType === 'regional') && (
            <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="business-name">
                        {accountType === 'regional' ? 'Organisation / Authority Name' : 'Business / Organization Name'}
                    </Label>
                    <Input 
                        id="business-name" 
                        placeholder={accountType === 'regional' ? 'e.g., National Park Scotland, Highland Council, Morayshire Council' : 'e.g., Global Tech Inc.'} 
                        required 
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                    />
                </div>
            </div>
        )}
        
        {accountType !== 'national' && accountType !== 'advertiser' && (
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                <Label htmlFor="gender">Gender</Label>
                <Select onValueChange={setGender} value={gender}>
                    <SelectTrigger id="gender">
                        <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                        {genders.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                    </SelectContent>
                </Select>
                </div>
                <div className="grid gap-2">
                    <div className="flex items-center">
                        <Label htmlFor="age-range">Age Range</Label>
                        {accountType === 'leader' && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-5 w-5 ml-1" onClick={(e) => e.preventDefault()}>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground" />
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Leadership Age Requirement</DialogTitle>
                                    </DialogHeader>
                                    <div className="py-4 space-y-4">
                                        <p>To ensure a safe and responsible environment, all Community Leaders must be 18 years of age or older.</p>
                                        <p>All leadership applications undergo a verification check by platform administrators before approval. We reserve the right to reject any application and, in cases of misrepresentation, may block the associated email from future registrations.</p>
                                    </div>
                                    <DialogFooter>
                                        <DialogClose asChild>
                                            <Button type="button">I Understand</Button>
                                        </DialogClose>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        )}
                    </div>
                    <Select onValueChange={setAgeRange} value={ageRange}>
                        <SelectTrigger id="age-range">
                            <SelectValue placeholder="Select..." />
                        </SelectTrigger>
                        <SelectContent>
                             {ageRanges.map(ar => (
                                <SelectItem 
                                    key={ar} 
                                    value={ar} 
                                    disabled={accountType === 'leader' && ar === 'Under 18'}
                                >
                                    {ar}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>
        )}


        <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
            id="email"
            type="email"
            placeholder="m@example.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            />
        </div>

        <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                    <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 text-muted-foreground"
                        onClick={() => setShowPassword(!showPassword)}
                    >
                        {showPassword ? <EyeOff /> : <Eye />}
                        <span className="sr-only">{showPassword ? 'Hide password' : 'Show password'}</span>
                    </Button>
                </div>
            </div>
            <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm Password</Label>
                <Input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                />
            </div>
        </div>
        
        {requiresLocation && (
            <div className="space-y-4 pt-4 border-t">
                <h3 className="text-lg font-medium">
                    {isRegionalAccount ? 'Regional Location & Area Selection' : 'Community Selection'}
                </h3>
                <CommunitySelector 
                    selection={communitySelection} 
                    onSelectionChange={handleCommunitySelection} 
                    showCommunityDropdown={!isRegionalAccount}
                    isLocationVerified={isLocationVerified} 
                    onVerificationChange={setIsLocationVerified}
                    allowCreation={true}
                    otherStateName={otherStateName}
                    onOtherStateNameChange={setOtherStateName}
                    otherRegionName={otherRegionName}
                    onOtherRegionNameChange={setOtherRegionName}
                    otherCommunityName={otherCommunityName}
                    onOtherCommunityNameChange={setOtherCommunityName}
                />

                {isRegionalAccount && (
                    <Alert className="bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800">
                        <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <AlertTitle className="text-emerald-800 dark:text-emerald-300 font-semibold">Regional Geographic Perimeter</AlertTitle>
                        <AlertDescription className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                            As a Regional Network Authority (such as National Park Authorities or Regional Councils), your account spans multiple towns and communities across your perimeter corners (e.g., Cairngorms perimeter). Select your base Country and Region above, and you will draw your exact boundary map in your Regional Back-Office.
                        </AlertDescription>
                    </Alert>
                )}
            </div>
        )}
    
        <div className="flex items-center space-x-2 pt-4 border-t">
            <Checkbox id="terms" checked={agreedToTerms} onCheckedChange={(checked) => setAgreedToTerms(checked as boolean)} />
            <label
                htmlFor="terms"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
            >
                I agree to the{" "}
                    <Dialog>
                        <DialogTrigger asChild>
                            <span className="underline text-primary cursor-pointer">Terms and Conditions</span>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl grid-rows-[auto,1fr,auto] p-0 max-h-[85vh]">
                            <DialogHeader className="p-6 pb-2 border-b">
                                <DialogTitle>Terms and Conditions</DialogTitle>
                            </DialogHeader>
                            <ScrollArea className="h-full">
                                <div className="p-6">
                                    <LegalDocumentDisplay documentId="0gcYGgZ39llhfQ9G4NNw" />
                                </div>
                            </ScrollArea>
                            <DialogFooter className="p-6 pt-4 border-t">
                                <DialogClose asChild><Button type="button">Close</Button></DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                .
            </label>
        </div>

        <Button 
            type="submit" 
            className="w-full" 
            disabled={!agreedToTerms || isCheckingLeader || isSubmitting || !communitySelectionComplete || showLeaderExistsDialog}
        >
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Create an account
        </Button>
      </form>
      <div className="text-center text-sm mt-4">
            Already have an account?{" "}
            <Link href="/" className="underline text-primary">
            Sign in
            </Link>
      </div>

        <Dialog open={showNoLeaderDialog} onOpenChange={setShowNoLeaderDialog}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Community Leader Needed!</DialogTitle>
                    <DialogDescription>
                         The community of <span className="font-bold">{selectedCommunityInfo?.name}</span> does not currently have a leader. This is a great opportunity to get involved!
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    <p className="text-sm text-muted-foreground">
                        As a Community Leader, you can manage content, approve businesses, and earn a 70% share of the revenue generated from your community hub. Would you like to be considered for this role?
                    </p>
                </div>
                <DialogFooter className="justify-between">
                    <Button variant="outline" onClick={() => setShowNoLeaderDialog(false)}>
                        No, continue with my {accountType} account
                    </Button>
                        <Button onClick={() => {
                            const targetId = selectedCommunityInfo?.id && selectedCommunityInfo.id !== 'new' ? selectedCommunityInfo.id : prefillCommunityParam;
                            router.push(targetId ? `/signup/leader?community=${encodeURIComponent(targetId)}` : '/signup/leader');
                        }}>
                        Yes, I want to be a Leader
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        <Dialog open={showLeaderExistsDialog} onOpenChange={setShowLeaderExistsDialog}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Community Already Managed</DialogTitle>
                    <DialogDescription>
                        The community of <span className="font-bold">{selectedCommunityInfo?.name}</span> already has a designated leader.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    <p className="text-sm text-muted-foreground">
                        You cannot register as a leader for a community that is already being managed. Please select a different community, or go back and choose a different account type (e.g., 'Personal' or 'Business') to join this community as a member.
                    </p>
                </div>
                <DialogFooter className="justify-between">
                    <Button variant="outline" asChild>
                       <Link href="/signup/account-type">
                           <ArrowLeft className="mr-2 h-4 w-4" /> Back to Account Types
                       </Link>
                    </Button>
                    <Button onClick={() => setShowLeaderExistsDialog(false)}>
                        Choose a Different Community
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        <Dialog open={showSuccessDialog} onOpenChange={(open) => {
            if (!open) {
                setShowSuccessDialog(false);
                router.push('/');
            }
        }}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader className="items-center text-center">
                    <div className="p-3 bg-green-100 dark:bg-green-900/50 rounded-full inline-block mb-4">
                        <MailCheck className="h-10 w-10 text-green-500" />
                    </div>
                    <DialogTitle className="text-2xl">Check Your Inbox!</DialogTitle>
                    <DialogDescription className="text-base text-muted-foreground !mt-4">
                        We've sent a verification link to <strong>{email}</strong>. Please click the link in the email to activate your account.
                        {claimedOnSignup && claimingBusiness && (
                          <>
                            <br /><br />
                            <strong>{claimingBusiness.businessName}</strong> has been claimed and linked to your new Free Business Account with a 14-day free live trial.
                          </>
                        )}
                    </DialogDescription>
                </DialogHeader>
                <div className="py-2 text-center text-sm text-muted-foreground">
                    Can't find the email? Don't forget to check your spam or junk folder.
                </div>
                <DialogFooter className="flex-col sm:flex-col sm:space-x-0 gap-2 mt-2">
                    <Button asChild className="w-full">
                        <a href="mailto:">Open Email</a>
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() =>
                        router.push(
                          claimedOnSignup && claimBusinessId
                            ? `/?redirect=/business/businesses/edit/${claimBusinessId}`
                            : '/'
                        )
                      }
                    >
                        Return to Login
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </>
  )
}
