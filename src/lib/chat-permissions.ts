export type ChatTier =
  | 'staff_admin'
  | 'community_leader'
  | 'regional_national_enterprise'
  | 'community_backoffice'
  | 'basic';

function norm(val: unknown): string {
  return String(val || '').trim().toLowerCase();
}

export function getChatTier(profile: any): ChatTier {
  if (!profile) return 'basic';

  const accountType = norm(profile.accountType);
  const role = norm(profile.role);
  const perms = profile.permissions || {};

  // 1. Community Leaders & Leader Back-Office Team
  // Note: In the Main Community Hub App, owner/admin accounts operating in a community
  // act as Community Leaders scoped strictly to their active community.
  const leaderRoles = [
    'leader',
    'president',
    'vice-president',
    'community_leader',
    'owner',
    'admin',
    'administrator',
    'superadmin',
  ];
  const communityRolesObj = profile.communityRoles || {};
  const hasCommunityLeaderRole = Object.values(communityRolesObj).some((cr: any) => {
    const r = norm(cr?.role);
    return (
      leaderRoles.includes(r) ||
      r === 'moderator' ||
      cr?.permissions?.hasBackOfficeAccess === true
    );
  });
  if (
    leaderRoles.includes(accountType) ||
    leaderRoles.includes(role) ||
    hasCommunityLeaderRole ||
    perms.hasBackOfficeAccess === true ||
    profile.isAdmin === true ||
    profile.isStaff === true
  ) {
    return 'community_leader';
  }

  // 2. Multi-Community / Regional / National / Enterprise Back-Office Accounts
  const regionalNationalRoles = [
    'regional',
    'regional_network',
    'national',
    'advertiser',
    'national_advertiser',
    'enterprise',
    'enterprise_partner',
  ];
  if (
    regionalNationalRoles.includes(accountType) ||
    regionalNationalRoles.includes(role) ||
    perms.isRegionalNetwork === true ||
    perms.isEnterprise === true ||
    perms.isNationalAdvertiser === true
  ) {
    return 'regional_national_enterprise';
  }

  // 3. Community-Scoped Back-Office Accounts (Business, Courier, Reporter, Police Liaison)
  const communityBackOfficeRoles = [
    'business',
    'courier',
    'reporter',
    'community_reporter',
    'police',
    'police-liaison-officer',
    'police_liaison',
  ];
  const hasCommunityBackOfficeRole = Object.values(communityRolesObj).some((cr: any) => {
    const r = norm(cr?.role);
    return communityBackOfficeRoles.includes(r);
  });
  if (
    communityBackOfficeRoles.includes(accountType) ||
    communityBackOfficeRoles.includes(role) ||
    hasCommunityBackOfficeRole ||
    perms.isBusinessOwner === true ||
    perms.isCourier === true ||
    perms.isReporter === true ||
    perms.isPoliceLiaison === true
  ) {
    return 'community_backoffice';
  }

  return 'basic';
}

export function canAccessChat(profile: any): boolean {
  return getChatTier(profile) !== 'basic';
}

export function canBrowseChatDirectory(profile: any): boolean {
  return getChatTier(profile) !== 'basic';
}

export function canContactPlatformSupport(profile: any): boolean {
  const tier = getChatTier(profile);
  return (
    tier === 'staff_admin' ||
    tier === 'community_leader' ||
    tier === 'regional_national_enterprise'
  );
}

export function getUserLinkedCommunityIds(profile: any): Set<string> {
  const ids = new Set<string>();
  if (!profile) return ids;

  const singleFields = [
    profile.communityId,
    profile.primaryCommunityId,
    profile.primaryHomeCommunityId,
    profile.homeCommunityId,
  ];
  singleFields.forEach((id) => {
    if (typeof id === 'string' && id.trim()) ids.add(id.trim());
  });

  if (profile.communityRoles && typeof profile.communityRoles === 'object') {
    Object.keys(profile.communityRoles).forEach((id) => {
      if (id.trim()) ids.add(id.trim());
    });
  }

  const arrayFields = [
    profile.additionalCommunityIds,
    profile.encompassedCommunityIds,
    profile.targetCommunityIds,
  ];
  arrayFields.forEach((arr) => {
    if (Array.isArray(arr)) {
      arr.forEach((id) => {
        if (typeof id === 'string' && id.trim()) ids.add(id.trim());
      });
    }
  });

  return ids;
}

function sharesAnyCommunity(a: any, b: any): boolean {
  const setA = getUserLinkedCommunityIds(a);
  const setB = getUserLinkedCommunityIds(b);
  for (const id of setA) {
    if (setB.has(id)) return true;
  }
  return false;
}

export function getActiveCommunityId(profile: any): string {
  if (!profile) return '';
  return (
    String(
      profile.impersonating?.communityId ||
        profile.communityId ||
        profile.homeCommunityId ||
        profile.primaryHomeCommunityId ||
        profile.primaryCommunityId ||
        ''
    ).trim()
  );
}

function isTargetRegisteredInCommunity(targetProfile: any, activeCommunityId: string): boolean {
  if (!activeCommunityId || !targetProfile) return false;
  const targetIds = getUserLinkedCommunityIds(targetProfile);
  return targetIds.has(activeCommunityId);
}

export function canChatWithTarget(viewerProfile: any, targetProfile: any): boolean {
  if (!viewerProfile || !targetProfile) return false;
  const viewerTier = getChatTier(viewerProfile);
  const targetTier = getChatTier(targetProfile);

  // Basic users never have access to chat and are always hidden from the directory
  if (viewerTier === 'basic' || targetTier === 'basic') return false;

  const activeCommunityId = getActiveCommunityId(viewerProfile);
  if (!activeCommunityId) return false;

  // Strict privacy: target MUST be registered in the viewer's active community
  if (!isTargetRegisteredInCommunity(targetProfile, activeCommunityId)) return false;

  // Community Leaders: can chat ONLY with back-office members & fellow leaders
  // registered in their exact active community.
  // (To contact HQ Admins, Leaders use the generic "Platform Administration" channel.)
  if (viewerTier === 'community_leader') {
    return true;
  }

  // Regional / National / Enterprise: can chat ONLY with Community Leaders
  // registered in their active community (plus generic "Platform Administration").
  if (viewerTier === 'regional_national_enterprise') {
    return targetTier === 'community_leader';
  }

  // Community Back-Office (Business, Courier, Reporter, Police Liaison):
  // can chat ONLY with Community Leaders registered in their active community.
  // Cannot see or message other businesses/back-office peers.
  if (viewerTier === 'community_backoffice') {
    return targetTier === 'community_leader';
  }

  return false;
}

export function getChatRoleLabel(profile: any): string {
  const tier = getChatTier(profile);
  const accountType = norm(profile?.accountType);
  const role = norm(profile?.role);
  const perms = profile?.permissions || {};

  if (tier === 'staff_admin') return 'HQ Admin Team';
  if (tier === 'community_leader') return 'Community Leader';
  if (accountType === 'regional' || perms.isRegionalNetwork) return 'Regional Network';
  if (accountType === 'enterprise' || perms.isEnterprise) return 'Enterprise Partner';
  if (accountType === 'advertiser' || accountType === 'national' || perms.isNationalAdvertiser) {
    return 'National Advertiser';
  }
  if (accountType === 'courier' || perms.isCourier) return 'Courier';
  if (accountType === 'reporter' || perms.isReporter) return 'Community Reporter';
  if (accountType === 'police-liaison-officer' || role === 'police-liaison-officer' || perms.isPoliceLiaison) {
    return 'Police Liaison';
  }
  if (accountType === 'business' || perms.isBusinessOwner) return 'Local Business';
  return 'Back Office';
}
