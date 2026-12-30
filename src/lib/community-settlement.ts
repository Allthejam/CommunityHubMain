export type CommunitySettlementOption = {
  value: string;
  label: string;
  examplePrefix: string;
};

export const COMMUNITY_SETTLEMENT_OPTIONS: CommunitySettlementOption[] = [
  { value: 'none', label: 'Standard (Community Name Only)', examplePrefix: 'Located in' },
  { value: 'Hamlet', label: 'Hamlet', examplePrefix: 'Located in the Hamlet of' },
  { value: 'Village', label: 'Village', examplePrefix: 'Located in the Village of' },
  { value: 'Parish', label: 'Parish', examplePrefix: 'Located in the Parish of' },
  { value: 'Town', label: 'Town', examplePrefix: 'Located in the Town of' },
  { value: 'Market Town', label: 'Market Town', examplePrefix: 'Located in the Market Town of' },
  { value: 'Coastal Town', label: 'Coastal Town', examplePrefix: 'Located in the Coastal Town of' },
  { value: 'Burgh', label: 'Burgh', examplePrefix: 'Located in the Burgh of' },
  { value: 'Royal Burgh', label: 'Royal Burgh', examplePrefix: 'Located in the Royal Burgh of' },
  { value: 'Borough', label: 'Borough', examplePrefix: 'Located in the Borough of' },
  { value: 'District', label: 'District', examplePrefix: 'Located in the District of' },
  { value: 'Ward', label: 'Ward', examplePrefix: 'Located in the Ward of' },
  { value: 'Neighbourhood', label: 'Neighbourhood', examplePrefix: 'Located in the Neighbourhood of' },
  { value: 'Suburb', label: 'Suburb', examplePrefix: 'Located in the Suburb of' },
  { value: 'Island Community', label: 'Island Community', examplePrefix: 'Located in the Island Community of' },
  { value: 'Glen', label: 'Glen', examplePrefix: 'Located in the Glen of' },
  { value: 'Valley', label: 'Valley', examplePrefix: 'Located in the Valley of' },
  { value: 'City', label: 'City', examplePrefix: 'Located in the City of' },
];

export function normalizeSettlementType(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean || clean === 'none') return '';
  return clean;
}

/**
 * Returns e.g. "Town of Grantown On Spey" when settlementType is "Town",
 * or "Grantown On Spey" when settlementType is unset.
 */
export function formatCommunityShortTitle(
  communityName?: string | null,
  settlementType?: string | null
): string | null {
  const name = (communityName || '').trim();
  if (!name) return null;
  const type = normalizeSettlementType(settlementType);
  if (!type) return name;
  return `${type} of ${name}`;
}

/**
 * Returns e.g. "Located in the Town of Grantown On Spey" when settlementType is "Town",
 * or "Located in Grantown On Spey" when settlementType is unset.
 */
export function formatCommunityLocatedLabel(
  communityName?: string | null,
  settlementType?: string | null
): string | null {
  const name = (communityName || '').trim();
  if (!name) return null;
  // Avoid double-prefixing if an already-formatted label is passed through
  if (/^located in\b/i.test(name)) return name;
  const type = normalizeSettlementType(settlementType);
  if (!type) return `Located in ${name}`;
  return `Located in the ${type} of ${name}`;
}
