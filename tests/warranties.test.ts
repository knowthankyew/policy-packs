import { describe, it, expect } from 'vitest';
import {
  LOADED_MAGNUSON_MOSS_RULES,
  LOADED_STATE_LEMON_LAWS,
  federalWarrantyPolicy,
  caWarrantyPolicy,
  nyWarrantyPolicy,
  flWarrantyPolicy,
  txWarrantyPolicy,
  maWarrantyPolicy,
  ilWarrantyPolicy,
  paWarrantyPolicy,
  njWarrantyPolicy,
  waWarrantyPolicy,
  policyToLemonLaw,
} from '../src/warranties';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

describe('Warranties Policy Pack Architecture', () => {
  it('loads and compiles Magnuson-Moss rules into executable case-insensitive RegExps with concrete metadata', () => {
    expect(LOADED_MAGNUSON_MOSS_RULES.length).toBe(7);

    for (const rule of LOADED_MAGNUSON_MOSS_RULES) {
      expect(rule.id).toMatch(/^[a-z0-9_]+$/);
      expect(rule.pattern).toBeInstanceOf(RegExp);
      expect(rule.pattern.flags).toContain('i');
      expect(rule.title.trim().length).toBeGreaterThan(8);
      expect(rule.severity).toMatch(/^(illegal|deceptive|caution)$/);
      expect(rule.statute).toMatch(/(15 U\.S\.C\.|16 C\.F\.R\.)/);
      expect(rule.lawName.trim().length).toBeGreaterThan(8);
      expect(['Unenforceable (Illegal)', 'Highly Questionable', 'Strictly Enforceable']).toContain(
        rule.enforceability,
      );
      expect(rule.consumerAdvice.trim().length).toBeGreaterThan(20);
    }
  });

  it('matches positive offending clauses and rejects benign compliant clauses for EVERY Magnuson-Moss rule', () => {
    const fixtures: Record<string, { positive: string[]; benign: string[] }> = {
      anti_tampering_sticker: {
        positive: [
          'Warranty void if seal is broken or sticker removed by user.',
          'Do not remove seal or tamper with label.',
        ],
        benign: [
          'Remove the clear protective shipping film from the display before turning on the device.',
          'Serial number labels help our support team identify your model during service.',
        ],
      },
      third_party_repair_ban: {
        positive: [
          'Warranty void if serviced by unauthorized third party repair shop.',
          'Customer must use only genuine factory parts to maintain coverage.',
        ],
        benign: [
          'Using independent repair services or compatible replacement parts does not void your warranty unless those parts caused the failure.',
          'Authorized service centers are available nationwide for your convenience.',
        ],
      },
      implied_warranty_disclaimer: {
        positive: [
          'Seller hereby disclaims all other warranties, express or implied, and sells product AS IS.',
          'This written warranty is in lieu of all other warranties, express or implied.',
        ],
        benign: [
          'This limited warranty gives you specific legal rights, and you may also have implied warranty rights that vary by state.',
          'Duration of implied warranties is aligned with applicable state law.',
        ],
      },
      mandatory_registration_card: {
        positive: [
          'You must mail warranty card within 10 days; warranty void unless registered within 14 days.',
          'Online registration required for coverage to take effect.',
        ],
        benign: [
          'Optional product registration is available online to receive safety recall notifications; proof of purchase establishes coverage.',
          'Keeping your sales receipt is sufficient to obtain warranty service.',
        ],
      },
      consumer_shipping_fee_demand: {
        positive: [
          'Customer must pay all shipping and handling charges for warranty returns.',
          'All shipping fees non-refundable under any warranty claim.',
        ],
        benign: [
          'For covered Full Warranty repairs, the manufacturer provides a prepaid return shipping label at no cost to you.',
          'Please retain the original box when dropping off your product at a local retail counter.',
        ],
      },
      unreasonable_notice_window: {
        positive: [
          'Buyer must notify within 7 days of delivery or claim void if not reported immediately.',
          'You must notify within 10 days of defect discovery.',
        ],
        benign: [
          'Please contact customer support within a reasonable time during the two-year warranty period to schedule service.',
          'Notice of any manufacturing defect may be submitted online at any point during the coverage term.',
        ],
      },
      forced_binding_arbitration: {
        positive: [
          'All disputes shall be resolved by mandatory binding arbitration; buyer waives all right to jury trial and agrees to no class action.',
        ],
        benign: [
          'Consumers may pursue claims in small claims court or participate in voluntary informal mediation.',
          'You may opt out of informal dispute settlement at any time and seek judicial remedies.',
        ],
      },
    };

    const ruleIds = LOADED_MAGNUSON_MOSS_RULES.map((r) => r.id);
    expect(Object.keys(fixtures).sort()).toEqual(ruleIds.sort());

    for (const rule of LOADED_MAGNUSON_MOSS_RULES) {
      const { positive, benign } = fixtures[rule.id];
      for (const offendingText of positive) {
        expect(rule.pattern.test(offendingText), `Expected ${rule.id} to match: ${offendingText}`).toBe(true);
      }
      for (const compliantText of benign) {
        expect(rule.pattern.test(compliantText), `Expected ${rule.id} NOT to match benign text: ${compliantText}`).toBe(
          false,
        );
      }
    }
  });

  it('loads State Lemon Laws across all 10 jurisdictions with valid metadata and transformations', () => {
    const rawPolicies = {
      DEFAULT: federalWarrantyPolicy,
      CA: caWarrantyPolicy,
      NY: nyWarrantyPolicy,
      FL: flWarrantyPolicy,
      TX: txWarrantyPolicy,
      MA: maWarrantyPolicy,
      IL: ilWarrantyPolicy,
      PA: paWarrantyPolicy,
      NJ: njWarrantyPolicy,
      WA: waWarrantyPolicy,
    };

    const jurisdictions = Object.keys(rawPolicies) as (keyof typeof rawPolicies)[];
    expect(jurisdictions.length).toBe(10);

    for (const code of jurisdictions) {
      const raw = rawPolicies[code];
      const lemon = LOADED_STATE_LEMON_LAWS[code];

      expect(lemon.stateCode).toBe(code === 'DEFAULT' ? 'US' : code);
      expect(lemon.stateName).toBe(raw.jurisdiction.name);
      expect(lemon.stateName.trim().length).toBeGreaterThan(2);
      expect(lemon.statuteRef).toMatch(/(Code|Stat\.|Law|ILCS|P\.S\.|N\.J\.S\.A\.|M\.G\.L\.|RCW|U\.C\.C\.)/i);
      expect(lemon.repairAttemptsThreshold).toBeGreaterThan(0);
      expect(lemon.daysOutOfServiceThreshold).toBeGreaterThan(0);
      expect(lemon.safetyDefectAttemptsThreshold).toBeGreaterThan(0);
      expect(lemon.coveragePeriod.trim().length).toBeGreaterThan(5);
      expect(lemon.remedies.length).toBeGreaterThan(0);
      expect(typeof lemon.impliedWarrantyWaivable).toBe('boolean');
      expect(typeof lemon.attorneyFeesShift).toBe('boolean');
      expect(lemon.specialRules.length).toBeGreaterThan(0);

      expect(raw.metadata.version).toMatch(/^\d{4}\.\d+$/);
      expect(raw.metadata.effectiveDate).toMatch(ISO_DATE_RE);
      expect(raw.metadata.lastAudited).toMatch(ISO_DATE_RE);
      expect(() => new URL(raw.metadata.officialSourceUrl!)).not.toThrow();
      if (code === 'FL') {
        expect(raw.metadata.officialSourceUrl).toMatch(/^https?:\/\//);
      } else {
        expect(raw.metadata.officialSourceUrl).toMatch(/^https:\/\//);
      }

      if (code !== 'DEFAULT') {
        expect(policyToLemonLaw(raw as typeof caWarrantyPolicy)).toEqual(lemon);
      }
    }
  });

  it('validates California Song-Beverly Consumer Warranty Act thresholds', () => {
    const ca = LOADED_STATE_LEMON_LAWS.CA;
    expect(ca.statuteRef).toContain('Cal. Civ. Code § 1793.2');
    expect(ca.repairAttemptsThreshold).toBe(4);
    expect(ca.daysOutOfServiceThreshold).toBe(30);
    expect(ca.safetyDefectAttemptsThreshold).toBe(2);
    expect(ca.impliedWarrantyWaivable).toBe(false);
    expect(ca.attorneyFeesShift).toBe(true);
  });
});
