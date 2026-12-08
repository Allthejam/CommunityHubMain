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

  // 1. HQ Staff / Site Admins
  const staffRoles = ['admin', 'administrator', 'superadmin', 'owner', 'staff'];
  if (
    staffRoles.includes(accountType) ||
    staffRoles.includes(role) ||
    profile.isAdmin === true ||
    profile.isStaff === true
  ) {
    return 'staff_admin';
  }

  // 2. Community Leaders & Leader Back-Office Team
  const leaderRoles = ['leader', 'president', 'vice-president', 'community_leader'];
  const communityRolesObj = profile.communityRoles || {};
  const hasCommunityLeaderRole = Object.values(communityRolesObj).some((cr: any) => {
    const r = norm(cr?.role);
    return (
      leaderRoles.includes(r) ||
      r === 'admin' ||
      r === 'moderator' ||
      cr?.permissions?.hasBackOfficeAccess === true
    );
  });
  if (
    leaderRoles.includes(accountType) ||
    leaderRoles.includes(role) ||
    hasCommunityLeaderRole ||
    perms.hasBackOfficeAccess === true
  ) {
    return 'community_leader';
  }

  // 3. Multi-Community / Regional / National / Enterprise Back-Office Accounts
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

  // 4. Community-Scoped Back-Office Accounts (Business, Courier, Reporter, Police Liaison)
  const communityBackOfficeRoles = [
    'business',
    'courier',
    'reporter',
    'community_reporter',
    'police',
    'police-liaison-officer',
    'police_liaison',
  ];
  if (
    communityBackOfficeRoles.includes(accountType) ||
    communityBackOfficeRoles.includes(role) ||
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

export function canChatWithTarget(viewerProfile: any, targetProfile: any): boolean {
  if (!viewerProfile || !targetProfile) return false;
  const viewerTier = getChatTier(viewerProfile);
  const targetTier = getChatTier(targetProfile);

  // Basic users never have access to chat and are always hidden from the directory
  if (viewerTier === 'basic' || targetTier === 'basic') return false;

  // HQ Staff / Admin team: can chat with fellow staff, Community Leaders, and Regional/National/Enterprise
  if (viewerTier === 'staff_admin') {
    return (
      targetTier === 'staff_admin' ||
      targetTier === 'community_leader' ||
      targetTier === 'regional_national_enterprise'
    );
  }

  // Community Leaders: can chat ONLY with back-office members & fellow leaders
  // registered in the exact same community. Individual admin accounts are hidden
  // (Leaders use the single generic "Platform Administration" channel instead).
  if (viewerTier === 'community_leader') {
    if (targetTier === 'staff_admin') return false;
    return sharesAnyCommunity(viewerProfile, targetProfile);
  }

  // Regional / National / Enterprise: can chat with Community Leaders of their
  // registered/covered communities (if linked). Individual admin accounts are hidden
  // (they use the single generic "Platform Administration" channel instead).
  if (viewerTier === 'regional_national_enterprise') {
    if (targetTier === 'staff_admin') return false;
    if (targetTier === 'community_leader') {
      return sharesAnyCommunity(viewerProfile, targetProfile);
    }
    return false;
  }

  // Community Back-Office (Business, Courier, Reporter, Police Liaison):
  // can ONLY chat with their Community Leaders
  if (viewerTier === 'community_backoffice') {
    if (targetTier === 'community_leader') {
      return sharesAnyCommunity(viewerProfile, targetProfile);
    }
    return false;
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
