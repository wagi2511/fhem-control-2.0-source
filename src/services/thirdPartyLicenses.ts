import generated from '../data/thirdPartyLicenses.build17.candidate.generated.json';

export type ThirdPartyLicenseSource = 'package' | 'repository-sibling' | 'platform-sibling' | 'manual-upstream' | 'not-found';

export type ThirdPartyLicenseComponent = {
  name: string;
  version: string;
  license: string;
  kind?: string;
  licenseFile: string | null;
  licenseText: string | null;
  noticeText: string | null;
  licenseTextSource: ThirdPartyLicenseSource;
  licenseTextOrigin?: string;
};

export type ThirdPartyLicenseData = {
  generatedAt: string;
  sourceSbom: string;
  scopeNote: string;
  status?: string;
  sourceMappingSha256?: string;
  totalComponents: number;
  componentsMissingLicenseText: number;
  components: ThirdPartyLicenseComponent[];
};

// Bundled with the app; all original texts are available offline.
// This is a Build-17 CANDIDATE from signed Build-16 evidence, not a
// release approval. Reconcile against the actual Build-17 Pod/Metro/IPA
// evidence and generate the approved release payload before distribution.
export const thirdPartyLicenses: ThirdPartyLicenseData = generated as ThirdPartyLicenseData;

export function filterThirdPartyLicenses(components: ThirdPartyLicenseComponent[], query: string): ThirdPartyLicenseComponent[] {
  const term = query.trim().toLowerCase();
  if (!term) return components;
  return components.filter((component) => component.name.toLowerCase().includes(term) || component.license.toLowerCase().includes(term));
}

export function summarizeLicensesByType(components: ThirdPartyLicenseComponent[]): { license: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const component of components) counts.set(component.license, (counts.get(component.license) ?? 0) + 1);
  return [...counts.entries()].map(([license, count]) => ({ license, count })).sort((a, b) => b.count - a.count || a.license.localeCompare(b.license, 'en'));
}
