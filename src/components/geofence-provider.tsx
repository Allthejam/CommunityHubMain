'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useGeofence } from '@/hooks/use-geofence';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Compass, Route, MapPin } from 'lucide-react';
import { muteCommunityGeofenceAction } from '@/lib/actions/geofenceActions';

export function GeofenceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, 'users', user.uid);
  }, [user, db]);

  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const [currentCommunityId, setCurrentCommunityId] = React.useState<string | null>(null);
  const [localMutedGeofences, setLocalMutedGeofences] = React.useState<string[]>([]);
  const [dismissedGeofences, setDismissedGeofences] = React.useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('dismissedGeofences');
        return stored ? JSON.parse(stored) : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  const dismissCommunityGeofence = React.useCallback((commId: string) => {
    setDismissedGeofences(prev => {
      if (prev.includes(commId)) return prev;
      const next = [...prev, commId];
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('dismissedGeofences', JSON.stringify(next));
      }
      return next;
    });
  }, []);

  // Synchronize active community ID from session storage or profile
  React.useEffect(() => {
    const syncCurrentCommunity = () => {
      if (typeof window !== 'undefined') {
        const storedId = sessionStorage.getItem('visitedCommunityId');
        const homeId = userProfile?.primaryHomeCommunityId || userProfile?.homeCommunityId || userProfile?.communityId;
        setCurrentCommunityId(storedId || homeId || null);

        // Load local muted geofences from LocalStorage
        const localMuted = localStorage.getItem('mutedGeofences');
        if (localMuted) {
          try {
            setLocalMutedGeofences(JSON.parse(localMuted));
          } catch (e) {
            console.error('Error parsing local muted geofences:', e);
          }
        }
      }
    };

    syncCurrentCommunity();

    if (typeof window !== 'undefined') {
      window.addEventListener('community-change', syncCurrentCommunity);
      window.addEventListener('commute-list-updated', syncCurrentCommunity);
      window.addEventListener('storage', syncCurrentCommunity);
      return () => {
        window.removeEventListener('community-change', syncCurrentCommunity);
        window.removeEventListener('commute-list-updated', syncCurrentCommunity);
        window.removeEventListener('storage', syncCurrentCommunity);
      };
    }
  }, [userProfile]);

  // CRITICAL: Do NOT activate GPS geofencing until userProfile has finished loading
  // (prevents race condition where cached boundaries fire a notice for the user's own home hub before profile loads)
  const isGeofenceEnabled = Boolean(
    user && !profileLoading && userProfile && userProfile?.settings?.geofenceEnabled !== false
  );
  const { enteredCommunity, setEnteredCommunity } = useGeofence(currentCommunityId, isGeofenceEnabled);
  const notifiedIdsRef = React.useRef<Set<string>>(new Set());

  // Collect ALL possible home community IDs for this user so home hub is ALWAYS ignored
  const homeCommunityIds = React.useMemo(() => {
    const ids = new Set<string>();
    if (!userProfile) return ids;
    const candidates = [
      (userProfile as any)?.primaryHomeCommunityId,
      (userProfile as any)?.homeCommunityId,
      (userProfile as any)?.primaryCommunityId,
      (userProfile as any)?.communityId,
    ];
    candidates.forEach((id) => {
      if (typeof id === 'string' && id.trim()) ids.add(id.trim());
    });
    return ids;
  }, [userProfile]);

  // Determine if the detected entry community has been muted or dismissed
  const isMuted = React.useMemo(() => {
    if (!enteredCommunity || !userProfile || profileLoading) return true;
    
    // CRITICAL: NEVER show boundary entry prompt for the user's own home community
    if (homeCommunityIds.has(enteredCommunity.id)) {
      return true;
    }

    const profileMuted = userProfile?.mutedGeofences || [];
    return profileMuted.includes(enteredCommunity.id) || localMutedGeofences.includes(enteredCommunity.id) || dismissedGeofences.includes(enteredCommunity.id);
  }, [enteredCommunity, userProfile, profileLoading, homeCommunityIds, localMutedGeofences, dismissedGeofences]);

  // Trigger a mobile device notification if system notifications are allowed
  React.useEffect(() => {
    if (!enteredCommunity || isMuted || enteredCommunity.id === currentCommunityId) return;
    if (notifiedIdsRef.current.has(enteredCommunity.id)) return;
    notifiedIdsRef.current.add(enteredCommunity.id);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      const title = `Community Travel Notice`;
      const options: NotificationOptions = {
        body: `We have located you in ${enteredCommunity.name}. Would you like to visit this community to see what is happening here?`,
        icon: 'https://i.postimg.cc/HnhWpVyt/HubLogo192x192.png',
        tag: `travel-notice-${enteredCommunity.id}`,
      };

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, options))
          .catch(() => {
            try {
              new Notification(title, options);
            } catch {}
          });
      } else {
        try {
          new Notification(title, options);
        } catch (e) {
          console.error('System notification error:', e);
        }
      }
    }
  }, [enteredCommunity, isMuted, currentCommunityId]);

  const handleSwitchCommunity = () => {
    if (!enteredCommunity) return;

    const targetId = enteredCommunity.id;
    const targetName = enteredCommunity.name;

    // Immediately mark as dismissed for this session so popups stop
    dismissCommunityGeofence(targetId);

    if (typeof window !== 'undefined') {
      sessionStorage.setItem('visitedCommunityId', targetId);
      window.dispatchEvent(new Event('community-change'));
    }

    setEnteredCommunity(null);
    setCurrentCommunityId(targetId);

    toast({
      title: `Now Visiting ${targetName}`,
      description: `Switched your view to ${targetName} so you can see what's happening locally.`,
    });

    router.push('/home');
    router.refresh();
  };

  const handleAddToCommuteList = async () => {
    if (!enteredCommunity) return;

    const targetId = enteredCommunity.id;
    const targetName = enteredCommunity.name;

    dismissCommunityGeofence(targetId);

    // Save to LocalStorage immediately
    const updatedLocal = Array.from(new Set([...localMutedGeofences, targetId]));
    setLocalMutedGeofences(updatedLocal);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mutedGeofences', JSON.stringify(updatedLocal));
    }

    // Save to Firestore if logged in
    if (user) {
      try {
        await muteCommunityGeofenceAction({
          userId: user.uid,
          communityId: targetId,
          communityName: targetName,
        });
      } catch (err) {
        console.error('Failed to sync commute list to database:', err);
      }
    }

    toast({
      title: 'Added to Commute List',
      description: `${targetName} will now be ignored. You can remove it anytime in Settings.`,
    });

    setEnteredCommunity(null);
  };

  const handleDismiss = () => {
    if (enteredCommunity) {
      dismissCommunityGeofence(enteredCommunity.id);
    }
    setEnteredCommunity(null);
  };

  // Only open the dialog if we have a detected community, it's not muted, AND user is not already viewing it
  const isOpen = !!enteredCommunity && !isMuted && enteredCommunity.id !== currentCommunityId;

  return (
    <>
      {children}

      <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
        <DialogContent className="max-w-md p-0 overflow-hidden border-t-4 border-t-teal-600">
          <div className="bg-gradient-to-b from-teal-50/80 to-transparent dark:from-teal-950/30 px-6 pt-6 pb-2">
            <DialogHeader className="space-y-3">
              <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white shadow-md">
                <Compass className="h-7 w-7" />
              </div>
              <div className="flex justify-center">
                <Badge className="bg-teal-600/15 text-teal-800 dark:text-teal-200 border-teal-500/30 text-[10px] font-bold uppercase tracking-wider gap-1">
                  <MapPin className="h-3 w-3" /> Community Travel Notice
                </Badge>
              </div>
              <DialogTitle className="text-center text-xl font-black tracking-tight">
                You&apos;re in {enteredCommunity?.name}
              </DialogTitle>
              <DialogDescription className="text-center text-sm leading-relaxed text-muted-foreground">
                We have located you inside the <strong>{enteredCommunity?.name}</strong> community boundary. Would you like to visit this community to see what is happening here?
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="px-6 pb-6 pt-3 space-y-3">
            <DialogFooter className="flex flex-col sm:flex-row gap-2">
              <Button
                onClick={handleSwitchCommunity}
                className="w-full sm:flex-1 bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold"
              >
                Visit {enteredCommunity?.name}
              </Button>
              <Button variant="outline" onClick={handleDismiss} className="w-full sm:flex-1">
                Not Now
              </Button>
            </DialogFooter>

            <div className="pt-3 border-t text-center space-y-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleAddToCommuteList}
                className="text-xs text-muted-foreground hover:text-amber-700 dark:hover:text-amber-300 flex items-center gap-1.5 mx-auto"
              >
                <Route className="h-3.5 w-3.5" />
                Add {enteredCommunity?.name} to my Commute List (Ignore)
              </Button>
              <p className="text-[11px] text-muted-foreground">
                Manage or remove communities from your Commute List anytime in Settings.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
