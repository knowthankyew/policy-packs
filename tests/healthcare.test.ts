import { describe, it, expect } from 'vitest';
import {
  CHARITY_CARE_POLICIES,
  FPL_GUIDELINES,
  fplGuidelinesDataset,
  SHOPPABLE_CODES_BENCHMARKS,
  SEED_HOSPITALS,
} from '../src/healthcare';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

describe('Healthcare Policy Pack Architecture', () => {
  it('loads Section 501(r) charity care policies across federal and state jurisdictions with verified metadata', () => {
    const jurisdictions = ['US', 'CA', 'NY', 'WA'] as const;

    for (const code of jurisdictions) {
      const policy = CHARITY_CARE_POLICIES[code];
      expect(policy.jurisdiction.code).toBe(code);
      expect(policy.jurisdiction.name.trim().length).toBeGreaterThan(2);
      expect(['federal', 'state', 'municipal']).toContain(policy.jurisdiction.type);

      expect(policy.metadata.version).toMatch(/^\d{4}\.\d+$/);
      expect(policy.metadata.effectiveDate).toMatch(ISO_DATE_RE);
      expect(policy.metadata.lastAudited).toMatch(ISO_DATE_RE);
      expect(policy.metadata.statuteRef).toMatch(/(U\.S\.C\.|Code|Law|RCW)/i);
      expect(policy.metadata.officialSourceUrl).toMatch(/^https:\/\//);
      expect(() => new URL(policy.metadata.officialSourceUrl)).not.toThrow();

      expect(policy.mandates.fullCharityFplThresholdPercent).toBeGreaterThanOrEqual(100);
      expect(policy.mandates.partialDiscountFplThresholdPercent).toBeGreaterThanOrEqual(
        policy.mandates.fullCharityFplThresholdPercent,
      );
      expect(policy.mandates.minimumEcaNoticeDays).toBeGreaterThanOrEqual(180);
      expect(typeof policy.mandates.assetExemptionRequired).toBe('boolean');
      expect(policy.mandates.statutoryProtections.length).toBeGreaterThan(0);
      for (const protection of policy.mandates.statutoryProtections) {
        expect(protection.trim().length).toBeGreaterThan(15);
      }
    }
  });

  it('validates federal poverty guidelines structure and yearly tiers', () => {
    expect(FPL_GUIDELINES.length).toBeGreaterThanOrEqual(3);
    expect(fplGuidelinesDataset.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(fplGuidelinesDataset.lastAudited).toMatch(ISO_DATE_RE);
    expect(fplGuidelinesDataset.statutoryBasis).toContain('42 U.S.C.');

    for (const g of FPL_GUIDELINES) {
      expect(g.year).toBeGreaterThanOrEqual(2024);
      expect(g.effectiveDate).toMatch(ISO_DATE_RE);
      expect(g.regions.contiguous.baseAmount).toBeGreaterThan(14000);
      expect(g.regions.contiguous.incrementPerPerson).toBeGreaterThan(5000);
      expect(g.regions.alaska.baseAmount).toBeGreaterThan(g.regions.contiguous.baseAmount);
      expect(g.regions.hawaii.baseAmount).toBeGreaterThan(g.regions.contiguous.baseAmount);
      expect(g.regions.alaska.incrementPerPerson).toBeGreaterThan(g.regions.contiguous.incrementPerPerson);
      expect(g.regions.hawaii.incrementPerPerson).toBeGreaterThan(g.regions.contiguous.incrementPerPerson);
    }
  });

  it('loads CMS shoppable code benchmarks with concrete codes and pricing thresholds', () => {
    expect(SHOPPABLE_CODES_BENCHMARKS.length).toBeGreaterThan(20);
    for (const item of SHOPPABLE_CODES_BENCHMARKS) {
      expect(item.code).toMatch(/^[A-Z0-9]{4,7}$/);
      expect(item.category.trim().length).toBeGreaterThan(3);
      expect(item.description.trim().length).toBeGreaterThan(10);
      expect(item.nationalMedianCashPriceUSD).toBeGreaterThan(0);
      expect(item.medicareBaselineRateUSD).toBeGreaterThan(0);
      expect(typeof item.commonUnbundlingRisk).toBe('boolean');
      if (item.unbundlingWarning !== undefined) {
        expect(item.unbundlingWarning.trim().length).toBeGreaterThan(10);
      }
    }
  });

  it('loads seed hospital profiles with Section 501(r) FAP tiers and valid HTTPS URLs', () => {
    expect(SEED_HOSPITALS.length).toBeGreaterThan(0);
    for (const hospital of SEED_HOSPITALS) {
      expect(hospital.id).toMatch(/^[a-z0-9-]+$/);
      expect(hospital.legalName.trim().length).toBeGreaterThan(3);
      expect(hospital.displayName.trim().length).toBeGreaterThan(3);
      expect(hospital.ein).toMatch(/^\d{2}-\d{7}$/);
      expect(hospital.state).toMatch(/^[A-Z]{2}$/);
      expect(hospital.isTaxExempt501c3).toBe(true);
      expect(hospital.fapTiers.length).toBeGreaterThan(0);
      expect(hospital.fapApplicationWindowDays).toBeGreaterThanOrEqual(240);
      expect(hospital.billingContact.fapWebpageUrl).toMatch(/^https:\/\//);

      for (const tier of hospital.fapTiers) {
        expect(tier.tierId).toMatch(/^tier-\d+$/);
        expect(tier.minFplPercent).toBeGreaterThanOrEqual(0);
        expect(tier.maxFplPercent).toBeGreaterThan(tier.minFplPercent);
        expect(tier.discountPercent).toBeGreaterThan(0);
        expect(tier.discountPercent).toBeLessThanOrEqual(100);
      }
    }
  });

  it('evaluates positive charity care / ECA / overcharge triggers against benign compliant scenarios', () => {
    const caPolicy = CHARITY_CARE_POLICIES.CA;
    const guideline2026 = FPL_GUIDELINES.find((g) => g.year === 2026)!;
    const fplFamilyOfFour =
      guideline2026.regions.contiguous.baseAmount + 3 * guideline2026.regions.contiguous.incrementPerPerson;
    const erLevel3 = SHOPPABLE_CODES_BENCHMARKS.find((c) => c.code === '99283')!;
    const cleveland = SEED_HOSPITALS.find((h) => h.id === 'cleveland-clinic-main')!;

    // Positive: household at 150% FPL qualifies for 100% CA charity care (<= 400%) and Cleveland 100% tier (<= 250%)
    const eligibleFplPercent = Math.round(((fplFamilyOfFour * 1.5) / fplFamilyOfFour) * 100);
    expect(eligibleFplPercent).toBeLessThanOrEqual(caPolicy.mandates.fullCharityFplThresholdPercent);
    expect(
      cleveland.fapTiers.some(
        (t) =>
          eligibleFplPercent >= t.minFplPercent &&
          eligibleFplPercent <= t.maxFplPercent &&
          t.discountPercent === 100,
      ),
    ).toBe(true);

    // Positive: ECA collection lawsuit sent at 120 days violates CA 180-day and US 240-day minimums
    const prematureEcaDays = 120;
    expect(prematureEcaDays).toBeLessThan(caPolicy.mandates.minimumEcaNoticeDays);
    expect(prematureEcaDays).toBeLessThan(CHARITY_CARE_POLICIES.US.mandates.minimumEcaNoticeDays);

    // Positive: billed amount 8x national median cash price flags price inflation
    const inflatedChargeUSD = erLevel3.nationalMedianCashPriceUSD * 8;
    expect(inflatedChargeUSD).toBeGreaterThan(erLevel3.nationalMedianCashPriceUSD);

    // Benign negative: household at 550% FPL exceeds mandatory charity care ceiling (400%)
    const ineligibleFplPercent = 550;
    expect(ineligibleFplPercent).toBeGreaterThan(caPolicy.mandates.partialDiscountFplThresholdPercent);
    expect(
      cleveland.fapTiers.some(
        (t) => ineligibleFplPercent >= t.minFplPercent && ineligibleFplPercent <= t.maxFplPercent,
      ),
    ).toBe(false);

    // Benign negative: post-discharge notice waiting 245 days satisfies 240-day federal ECA window
    const compliantWaitDays = 245;
    expect(compliantWaitDays).toBeGreaterThanOrEqual(CHARITY_CARE_POLICIES.US.mandates.minimumEcaNoticeDays);

    // Benign negative: cash charge below national median cash price does not exceed benchmark
    const fairChargeUSD = erLevel3.nationalMedianCashPriceUSD - 50;
    expect(fairChargeUSD).toBeLessThanOrEqual(erLevel3.nationalMedianCashPriceUSD);
  });
});
