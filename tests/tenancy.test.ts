import { describe, it, expect } from 'vitest';
import {
  JURISDICTION_RULES,
  JURISDICTION_OPTIONS,
  SAMPLE_LEASES,
  TenancyRuleItem,
} from '../src/tenancy';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CATEGORIES = new Set([
  'SecurityDeposit',
  'LateFees',
  'EntryNotice',
  'HabitabilityRepairs',
  'EvictionLockout',
  'TerminationRenewal',
  'Disclosures',
  'General',
]);

/**
 * Evaluates a tenancy rule against clause text: returns true only when at least
 * one triggerPattern matches AND no contraIndicatorPattern suppresses it.
 */
function matchesTenancyRule(rule: TenancyRuleItem, text: string): boolean {
  const triggered = rule.triggerPatterns.some((p) => new RegExp(p, 'i').test(text));
  if (!triggered) return false;
  const suppressed = rule.contraIndicatorPatterns.some((p) => new RegExp(p, 'i').test(text));
  return !suppressed;
}

describe('Tenancy Policy Pack Architecture', () => {
  it('loads all 6 tenancy jurisdiction packs with concrete metadata and valid citations', () => {
    const jurisdictions = ['FED', 'CA', 'NY', 'TX', 'FL', 'IL'] as const;

    for (const code of jurisdictions) {
      const pack = JURISDICTION_RULES[code];
      expect(pack.jurisdiction).toBe(code);
      expect(pack.jurisdictionName.trim().length).toBeGreaterThan(3);
      expect(pack.statuteVersion).toMatch(/202\d/);
      expect(pack.lastAudited).toMatch(ISO_DATE_RE);
      expect(() => new URL(pack.officialSourceUrl)).not.toThrow();
      if (code === 'FL') {
        expect(pack.officialSourceUrl).toMatch(/^https?:\/\//);
      } else {
        expect(pack.officialSourceUrl).toMatch(/^https:\/\//);
      }
      expect(pack.rules.length).toBeGreaterThan(0);

      for (const rule of pack.rules) {
        expect(rule.id).toMatch(/^[A-Z]{2,3}(?:-[A-Z]+)+-\d{2}$/);
        expect(VALID_CATEGORIES.has(rule.category)).toBe(true);
        expect(rule.name.trim().length).toBeGreaterThan(5);
        expect(rule.severity).toMatch(/^(Standard|Watch|LikelyUnenforceable)$/);
        expect(rule.statuteCitation).toMatch(/(§|U\.S\.C\.|Civ\.|Prop\.|ILCS|Stat\.|RPP|GOB|Code|Act)/i);
        expect(rule.statuteSummary.trim().length).toBeGreaterThan(20);
        expect(() => new URL(rule.officialUrl)).not.toThrow();
        if (code === 'FL') {
          expect(rule.officialUrl).toMatch(/^https?:\/\//);
        } else {
          expect(rule.officialUrl).toMatch(/^https:\/\//);
        }
        expect(rule.triggerPatterns.length).toBeGreaterThan(0);
        expect(Array.isArray(rule.contraIndicatorPatterns)).toBe(true);
        expect(rule.disputeTemplate.trim().length).toBeGreaterThan(20);

        for (const p of [...rule.triggerPatterns, ...rule.contraIndicatorPatterns]) {
          expect(() => new RegExp(p, 'i')).not.toThrow();
        }
      }
    }
  });

  it('matches positive offending clauses and ignores benign/contra-indicated clauses for ALL 30 tenancy rules', () => {
    const fixtures: Record<string, { positive: string; benign: string }> = {
      // California
      'CA-SEC-DEP-CAP-01': {
        positive: "Tenant shall deposit two months' rent as a security deposit prior to move-in.",
        benign: 'Security deposit shall equal to one month rent and not exceed one month total.',
      },
      'CA-SEC-DEP-RET-02': {
        positive: 'Landlord shall have 45 days after surrender to return the security deposit.',
        benign: 'Landlord shall return the security deposit with an itemized statement within 21 days.',
      },
      'CA-ENTRY-NOT-03': {
        positive: 'Landlord may enter the premises at any time without prior notice.',
        benign: 'Landlord may enter only after 24 hours written notice, except in case of emergency.',
      },
      'CA-EVICT-SLF-04': {
        positive: 'Landlord may change door locks and shut off utilities without court order.',
        benign: 'Any eviction or possession recovery shall proceed exclusively through judicial court process.',
      },
      'CA-HABIT-REP-05': {
        positive: 'Tenant waives implied warranty of habitability and agrees to be solely responsible for all repairs.',
        benign: 'Landlord shall maintain the premises in habitable condition in compliance with Civil Code 1941.1.',
      },
      'CA-LATE-FEE-06': {
        positive: 'Tenant shall pay a late fee of $250 plus $25 per day for delinquent rent.',
        benign: 'A reasonable late charge reflecting actual administrative costs may apply after a grace period.',
      },

      // Florida
      'FL-SEC-DEP-RET-01': {
        positive: 'Within 60 days after move-out, Landlord shall return the deposit.',
        benign: 'Landlord shall return the security deposit within 15 days or send notice of claim within 30 days.',
      },
      'FL-ENTRY-NOT-02': {
        positive: 'Landlord may enter for inspection at any time without notice, or with 12 hours notice.',
        benign: 'Landlord shall provide at least 24 hours notice prior to entering for routine repairs.',
      },
      'FL-PROHIB-PRAC-03': {
        positive: 'Landlord may terminate utilities and change locks without court order upon default.',
        benign: 'Utilities remain active throughout the lease and possession requires a writ of possession.',
      },
      'FL-HABIT-REP-04': {
        positive: 'Tenant waives all landlord maintenance and repair duties and waives rights under Section 83.51.',
        benign: 'Landlord maintains all exterior walls, plumbing, and heating systems as required by Florida Statutes.',
      },

      // Illinois
      'IL-SEC-DEP-RET-01': {
        positive: 'Within 60 days after surrender, Landlord shall return the deposit.',
        benign: 'Landlord shall itemize deductions within 30 days and return the deposit within 45 days.',
      },
      'IL-EVICT-SLF-02': {
        positive: 'Landlord may lockout tenant without court order and tenant waives right to judicial eviction.',
        benign: 'Possession may only be recovered pursuant to the Illinois Forcible Entry and Detainer Act.',
      },
      'IL-RETALIAT-03': {
        positive: 'Tenant agrees not to report code violations and waives right to report code issues to the city.',
        benign: 'Tenant retains full statutory rights to contact municipal building inspectors regarding code issues.',
      },
      'IL-DEP-INT-04': {
        positive: 'Security deposit shall not bear interest and tenant waives rights under the Security Deposit Interest Act.',
        benign: 'For properties with less than 25 units or single-family homes, statutory interest rules apply as provided by law.',
      },

      // New York
      'NY-SEC-DEP-CAP-01': {
        positive: "Tenant must pay two months' rent as security deposit upon lease execution.",
        benign: 'The security deposit shall be in an amount not to exceed one month rent.',
      },
      'NY-SEC-DEP-RET-02': {
        positive: 'Landlord will return deposit within 45 days after tenant vacates.',
        benign: 'Landlord shall return the security deposit and itemized receipt within 14 days of vacating.',
      },
      'NY-ENTRY-NOT-06': {
        positive: 'Landlord may enter the apartment at any hour without notice.',
        benign: 'Landlord may enter without notice solely in an emergency, and otherwise with reasonable advance notice.',
      },
      'NY-LATE-FEE-03': {
        positive: 'If rent is not paid by the 2nd of the month, a late fee of 10% ($300) applies.',
        benign: 'A late fee of the lesser of $50 or 5% applies only if rent is more than five days past due.',
      },
      'NY-EVICT-SLF-04': {
        positive: 'Landlord may pad-lock doors and turn off heat without court proceedings.',
        benign: 'Owner may seek eviction only via summary judicial proceeding in Housing Court.',
      },
      'NY-HABIT-WAR-05': {
        positive: 'Tenant waives warranty of habitability and tenant waives Section 235-b.',
        benign: 'Owner warrants that the premises are fit for human habitation under RPL Section 235-b.',
      },
      'NY-OCCUP-ROOM-07': {
        positive: 'No roommates allowed; occupancy strictly limited to named tenant.',
        benign: 'Permitted occupants may reside in the apartment subject to legal occupancy limit and overcrowding standards.',
      },

      // Texas
      'TX-SEC-DEP-RET-01': {
        positive: 'Within 60 days after surrender, Landlord shall refund the deposit.',
        benign: 'Landlord shall refund the security deposit within 30 days after tenant surrenders possession.',
      },
      'TX-LATE-FEE-02': {
        positive: 'Tenant owes a late fee on the 1st day of 20% of monthly rent.',
        benign: 'A reasonable late fee applies only after two full days grace period following the due date.',
      },
      'TX-LOCKOUT-SLF-03': {
        positive: 'Landlord may immediately lockout tenant without providing key and tenant waives rights under Section 92.0081.',
        benign: 'Door locks and access keys are governed strictly by Texas Property Code statutory notice procedures.',
      },
      'TX-UTIL-SHUT-04': {
        positive: 'Landlord may disconnect electricity and cut off water if rent is late.',
        benign: 'Landlord shall not interrupt utilities except during bona fide repairs or an emergency.',
      },
      'TX-HABIT-REP-05': {
        positive: 'Tenant waives all landlord duty to repair and waives all rights under Subchapter B.',
        benign: 'Landlord will diligently repair conditions materially affecting the physical health or safety of an ordinary tenant.',
      },

      // Federal
      'FED-FHA-FAM-01': {
        positive: 'Adults only community; no children permitted and extra fee for children applies.',
        benign: 'This qualified housing for older persons community restricts residency to 55 and older under HOPA.',
      },
      'FED-FHA-DIS-02': {
        positive: 'No animals under any circumstances; service animals must pay a pet deposit.',
        benign: 'Standard pets require approval; reasonable accommodations are granted free of charge for assistance animals.',
      },
      'FED-SCRA-MIL-03': {
        positive: 'No early termination for military deployment; tenant waives all rights under the SCRA.',
        benign: 'Active-duty servicemembers may terminate this lease upon receipt of qualifying deployment orders.',
      },
      'FED-LEAD-DISC-04': {
        positive: 'Disclosure: housing built prior to 1978 may contain lead-based paint.',
        benign: 'Housing built prior to 1978: Landlord has provided the EPA Protect Your Family From Lead in Your Home lead hazard information pamphlet.',
      },
    };

    const allRuleIds = Object.values(JURISDICTION_RULES).flatMap((p) => p.rules.map((r) => r.id));
    expect(allRuleIds.length).toBe(30);
    expect(Object.keys(fixtures).sort()).toEqual(allRuleIds.sort());

    for (const pack of Object.values(JURISDICTION_RULES)) {
      for (const rule of pack.rules) {
        const { positive, benign } = fixtures[rule.id];
        expect(
          matchesTenancyRule(rule, positive),
          `Expected rule ${rule.id} to match offending clause: ${positive}`,
        ).toBe(true);
        expect(
          matchesTenancyRule(rule, benign),
          `Expected rule ${rule.id} NOT to match benign/contra-indicated clause: ${benign}`,
        ).toBe(false);

        if (rule.contraIndicatorPatterns.length > 0) {
          const contraSamples: Record<string, string> = {
            'CA-SEC-DEP-CAP-01': 'not exceed one month',
            'CA-SEC-DEP-RET-02': '21 days',
            'CA-ENTRY-NOT-03': 'except in case of emergency',
            'FL-SEC-DEP-RET-01': '15 days',
            'FL-ENTRY-NOT-02': '24 hours',
            'IL-SEC-DEP-RET-01': '30 days',
            'IL-DEP-INT-04': 'less than 25 units',
            'NY-SEC-DEP-CAP-01': 'not to exceed one month',
            'NY-SEC-DEP-RET-02': '14 days',
            'NY-ENTRY-NOT-06': 'emergency',
            'NY-LATE-FEE-03': 'lesser of $50 or 5%',
            'NY-OCCUP-ROOM-07': 'legal occupancy limit',
            'TX-SEC-DEP-RET-01': '30 days',
            'TX-LATE-FEE-02': 'two full days',
            'TX-UTIL-SHUT-04': 'bona fide repairs',
            'FED-FHA-FAM-01': 'housing for older persons',
            'FED-LEAD-DISC-04': 'lead hazard information pamphlet',
          };
          const combined = `${positive} (${contraSamples[rule.id]})`;
          expect(
            matchesTenancyRule(rule, combined),
            `Expected contraIndicatorPattern to suppress ${rule.id} on: ${combined}`,
          ).toBe(false);
        }
      }
    }
  });

  it('validates California AB 12 deposit cap and return rules against SAMPLE_LEASES.ca', () => {
    const ca = JURISDICTION_RULES.CA;
    const depositCapRule = ca.rules.find((r) => r.id === 'CA-SEC-DEP-CAP-01')!;
    expect(depositCapRule.statuteCitation).toContain('1950.5(c)');
    expect(depositCapRule.severity).toBe('LikelyUnenforceable');
    expect(matchesTenancyRule(depositCapRule, SAMPLE_LEASES.ca.text)).toBe(true);

    const depositReturnRule = ca.rules.find((r) => r.id === 'CA-SEC-DEP-RET-02')!;
    expect(depositReturnRule.statuteCitation).toContain('1950.5(g)');
    expect(matchesTenancyRule(depositReturnRule, SAMPLE_LEASES.ca.text)).toBe(true);

    // Every rule in CA should fire on SAMPLE_LEASES.ca; none of FED-FHA-FAM-01 should fire on CA lease
    for (const rule of ca.rules) {
      expect(matchesTenancyRule(rule, SAMPLE_LEASES.ca.text)).toBe(true);
    }
    const fedFamRule = JURISDICTION_RULES.FED.rules.find((r) => r.id === 'FED-FHA-FAM-01')!;
    expect(matchesTenancyRule(fedFamRule, SAMPLE_LEASES.ca.text)).toBe(false);
  });

  it('exports valid jurisdiction options and sample leases with expected triggers', () => {
    expect(JURISDICTION_OPTIONS.length).toBe(6);
    expect(SAMPLE_LEASES.ca.jurisdiction).toBe('CA');
    expect(SAMPLE_LEASES.ny.jurisdiction).toBe('NY');
    expect(SAMPLE_LEASES.fed.jurisdiction).toBe('FED');
    expect(SAMPLE_LEASES.ca.text).toContain('Pacific Crest Management');

    // NY and FED sample leases trigger their respective unlawful clauses
    expect(matchesTenancyRule(JURISDICTION_RULES.NY.rules.find((r) => r.id === 'NY-SEC-DEP-CAP-01')!, SAMPLE_LEASES.ny.text)).toBe(true);
    expect(matchesTenancyRule(JURISDICTION_RULES.FED.rules.find((r) => r.id === 'FED-SCRA-MIL-03')!, SAMPLE_LEASES.fed.text)).toBe(true);
  });
});
