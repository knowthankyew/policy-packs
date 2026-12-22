import { describe, it, expect } from 'vitest';
import {
  ALL_POLICY_PACKS,
  compilePolicyPack,
  COMPILED_POLICY_RULES,
  usFederalPack,
  stateArlPack,
  ukDmccPack,
  euCrdPack,
  STATUTE_CATALOG,
  StatuteRule,
} from '../src/subscriptions';
import safeRegex from 'safe-regex';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VACATED_CFR_RE = /\b16\s*CFR\s*(?:Part|§)\s*425\b/i;

function matchesStatuteRule(rule: StatuteRule, text: string): boolean {
  const triggered = rule.triggerPatterns.some((p) => new RegExp(p, 'i').test(text));
  if (!triggered) return false;
  const excepted = (rule.negativeExceptions ?? []).some((p) => new RegExp(p, 'i').test(text));
  return !excepted;
}

describe('Subscriptions Policy Pack Architecture', () => {
  it('loads valid bundled declarative policy packs with concrete legal metadata', () => {
    expect(ALL_POLICY_PACKS.length).toBe(4);
    expect(usFederalPack.packId).toBe('us-federal');
    expect(stateArlPack.packId).toBe('state-arl');
    expect(ukDmccPack.packId).toBe('uk-dmcc');
    expect(euCrdPack.packId).toBe('eu-crd');

    for (const pack of ALL_POLICY_PACKS) {
      expect(pack.packId).toMatch(/^[a-z0-9-]+$/);
      expect(pack.name.trim().length).toBeGreaterThan(5);
      expect(pack.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(pack.jurisdiction.trim().length).toBeGreaterThanOrEqual(2);
      expect(pack.rules.length).toBeGreaterThan(0);

      for (const rule of pack.rules) {
        expect(rule.id).toMatch(/^[A-Z0-9-]+$/);
        expect(rule.title.trim().length).toBeGreaterThan(5);
        expect(rule.category.trim().length).toBeGreaterThan(3);
        expect(rule.classification.trim().length).toBeGreaterThan(3);
        expect(rule.severity).toMatch(/^(CRITICAL|WARNING|INFO)$/);
        expect(rule.patterns.length).toBeGreaterThan(0);
        expect(rule.statute.code.trim().length).toBeGreaterThan(2);
        expect(rule.statute.code).not.toMatch(VACATED_CFR_RE);
        expect(rule.statute.title.trim().length).toBeGreaterThan(5);
        expect(rule.statute.plainExplanation.trim().length).toBeGreaterThan(20);
        expect(rule.explanation.trim().length).toBeGreaterThan(20);
        expect(rule.recommendation.trim().length).toBeGreaterThan(15);

        if (rule.tracking) {
          expect(Array.isArray(rule.tracking.apiKeywords)).toBe(true);
          expect(rule.tracking.apiKeywords.length).toBeGreaterThan(0);
          expect(rule.tracking.lastVerifiedDate).toMatch(ISO_DATE_RE);
        }
      }
    }
  });

  it('compiles declarative string patterns into executable, case-insensitive, ReDoS-safe RegExps', () => {
    for (const pack of ALL_POLICY_PACKS) {
      const compiled = compilePolicyPack(pack);
      expect(compiled.length).toBe(pack.rules.length);

      for (const rule of compiled) {
        for (const pattern of rule.patterns) {
          expect(pattern).toBeInstanceOf(RegExp);
          expect(pattern.flags).toContain('i');
          expect(safeRegex(pattern)).toBe(true);
        }
      }
    }
  });

  it('verifies COMPILED_POLICY_RULES populates all 19 detection rules and matches positive vs benign clauses', () => {
    expect(COMPILED_POLICY_RULES.length).toBe(19);

    const fixtures: Record<string, { positive: string; benign: string }> = {
      'AR-001': {
        positive: 'Your subscription will automatically renew each month unless you cancel.',
        benign: 'Your one-time 30-day pass expires automatically with no recurring charges.',
      },
      'AR-002': {
        positive: 'To cancel, you must call customer support during business hours.',
        benign: 'You may cancel anytime with one click inside your online account settings.',
      },
      'ARB-001': {
        positive: 'Any dispute arising hereunder shall be resolved by binding arbitration administered by the American Arbitration Association.',
        benign: 'Any dispute may be brought in small claims court or state court of competent jurisdiction.',
      },
      'ARB-002': {
        positive: 'You waive any right to bring any class action and agree to bring any claim on an individual basis.',
        benign: 'Nothing in these terms limits your right to participate in collective legal remedies.',
      },
      'ARB-003': {
        positive: 'You have the right to opt-out of this arbitration agreement; opt-out notice must be postmarked within 30 days.',
        benign: 'You may file claims directly in court without sending any opt-out letter.',
      },
      'UNI-001': {
        positive: 'We reserve the right to modify these terms at any time without notice; modifications are effective immediately upon posting.',
        benign: 'Material changes require 30 days advance email notice and your affirmative consent.',
      },
      'UNI-002': {
        positive: 'Your continued use of the service constitutes your acceptance of the updated agreement.',
        benign: 'Updated terms take effect only after you explicitly review and click Accept.',
      },
      'AR-003': {
        positive: 'Your free trial will automatically convert to a paid plan; after the trial period, the regular rate will apply.',
        benign: 'Your free trial ends after 14 days with no card required and no automatic billing.',
      },
      'SURV-001': {
        positive: 'We share your personal information with data brokers for targeted cross-context advertising and may sell your information.',
        benign: 'We never sell, rent, or share your personal data with third-party advertisers or brokers.',
      },
      'SURV-002': {
        positive: 'The app collects precise geolocation data even while closed in the background.',
        benign: 'Location access is used only on-device while actively viewing the map and is never stored.',
      },
      'US-CO-001': {
        positive: 'Automatic renewal for Colorado subscribers proceeds without advance notice under C.R.S. terms.',
        benign: 'Colorado subscribers receive written renewal reminder notices 25 to 40 days before renewal.',
      },
      'US-IL-001': {
        positive: 'Automatic renewal for Illinois subscribers requires written notice only by mail or must call to cancel.',
        benign: 'Illinois subscribers can cancel online anytime through their account dashboard.',
      },
      'US-OR-001': {
        positive: 'Oregon subscribers receive no cancellation details and no written acknowledgment upon signup.',
        benign: 'Oregon subscribers receive a clear written acknowledgment detailing cancellation procedures.',
      },
      'UK-AR-001': {
        positive: 'Your subscription will automatically renew without prior notice; no renewal reminder will be sent prior to billing.',
        benign: 'Under UK law, we send clear renewal reminder notices before every renewal period.',
      },
      'UK-AR-002': {
        positive: 'Subscriber waives cooling-off rights; cancellation is not permitted within 14 days.',
        benign: 'You retain a full 14-day statutory cooling-off period to cancel for a full refund.',
      },
      'UK-CONS-001': {
        positive: 'We reserve the right to vary subscription fees at any time; material changes are effective immediately in the UK.',
        benign: 'Any UK price variation is announced 30 days in advance with a penalty-free right to exit.',
      },
      'EU-AR-001': {
        positive: 'An additional monthly subscription option is pre-selected unless you uncheck to remove.',
        benign: 'All optional add-ons start unchecked and require explicit opt-in selection.',
      },
      'EU-AR-002': {
        positive: 'By subscribing you waive your statutory right of withdrawal and forfeit your cooling-off period.',
        benign: 'EU consumers enjoy an unrestricted 14-day statutory right of withdrawal.',
      },
      'EU-SURV-001': {
        positive: 'By subscribing you agree to our cookie policy and cross-site tracking; agreeing to these terms includes consent to profiling.',
        benign: 'Analytics cookies are strictly optional and disabled by default in your privacy settings.',
      },
    };

    const ruleIds = COMPILED_POLICY_RULES.map((r) => r.id);
    expect(Object.keys(fixtures).sort()).toEqual(ruleIds.sort());

    for (const rule of COMPILED_POLICY_RULES) {
      const { positive, benign } = fixtures[rule.id];
      expect(
        rule.patterns.some((rx) => rx.test(positive)),
        `Expected ${rule.id} to match offending text: ${positive}`,
      ).toBe(true);
      expect(
        rule.patterns.some((rx) => rx.test(benign)),
        `Expected ${rule.id} NOT to match benign text: ${benign}`,
      ).toBe(false);
    }
  });

  it('verifies STATUTE_CATALOG metadata and matches positive vs benign/excepted clauses across all 17 rules', () => {
    const jurisdictions = ['FTC', 'CA', 'NY', 'IL', 'CO', 'DE'] as const;
    const fixtures: Record<string, { positive: string; benign: string }> = {
      'FTC-CTC-01': {
        positive: 'Customers must cancel by calling 1-800-555-0199; cancellations are not accepted online.',
        benign: 'Call 1-800-555-0199 to cancel or cancel online anytime via your account settings.',
      },
      'FTC-SAVE-02': {
        positive: 'In order to cancel, you must speak with a retention specialist before cancellation.',
        benign: 'Click Cancel anytime; an optional survey is shown if you wish to provide feedback.',
      },
      'FTC-DISC-03': {
        positive: 'Membership automatically renews without further notice unless cancelled.',
        benign: 'Membership renews monthly; we will send you a reminder notice before each charge.',
      },
      'FTC-HIKE-04': {
        positive: 'Company reserves the right to change subscription fees at any time without prior notice.',
        benign: 'Company reserves the right to change fees with at least 30 days advance notice.',
      },
      'FTC-TRIAL-05': {
        positive: 'Your free trial will automatically convert into a paid subscription unless cancelled.',
        benign: 'Your free trial will convert into a paid subscription, and we will remind you before your trial ends.',
      },
      'CA-ARL-01': {
        positive: 'The only way to cancel is required to call customer service to cancel; cancellations cannot be accepted online.',
        benign: 'You can cancel anytime in your account settings via our online cancellation link.',
      },
      'CA-ARL-02': {
        positive: 'Subscription auto-renews annually without advance notice unless you cancel 30 days prior to renewal.',
        benign: 'Annual plan renews automatically; we will send you a notice 15 to 45 days prior.',
      },
      'CA-ARL-03': {
        positive: 'All charges are final and non-refundable upon renewal with no refunds for partial terms.',
        benign: 'Renewal charges are non-refundable except where prohibited by law and subject to applicable statutory refund rights.',
      },
      'CA-ARL-04': {
        positive: 'By clicking "I Agree" you agree to our Terms of Service which contain recurring charges.',
        benign: 'Stand-alone automatic renewal disclosure with separately displayed renewal terms.',
      },
      'NY-ARL-01': {
        positive: 'Subscribers are required to call customer care to cancel; cancellations cannot be accepted online.',
        benign: 'Subscribers may terminate exclusively online and cancel directly in account settings.',
      },
      'NY-ARL-02': {
        positive: 'Annual subscription will auto-renew without written notice unless cancelled 30 days prior.',
        benign: 'Annual subscription renews with notice 15 to 30 days prior to renewal.',
      },
      'IL-ACRA-01': {
        positive: 'This contract automatically renews for a period of 12 months unless cancelled prior.',
        benign: 'Contract renews with notice 30 to 60 days before the renewal deadline.',
      },
      'IL-ACRA-02': {
        positive: 'Members are required to call customer support to cancel; cancellation only by phone.',
        benign: 'Members may terminate the contract online and cancel online at any time.',
      },
      'CO-ARCA-01': {
        positive: 'Subscribers are required to call customer service; cancellation accepted only by phone.',
        benign: 'Subscribers may use the direct cancellation link or button to cancel online in your portal.',
      },
      'CO-ARCA-02': {
        positive: 'Plan auto-renews annually unless cancelled and is renewed for an additional year without notice.',
        benign: 'Plan renews with written notice 25 to 40 days prior to the deadline.',
      },
      'DE-ARL-01': {
        positive: 'Plan renews automatically for an additional term without notice or affirmative consent.',
        benign: 'Plan renews under clearly disclosed renewal terms with notice provided in advance.',
      },
      'DE-ARL-02': {
        positive: 'Contracts for 12 months will auto-renew for successive one-year terms without written notice.',
        benign: 'Contracts renew with notice 30 to 60 days in advance via written reminder sent before renewal.',
      },
    };

    const allCatalogRuleIds: string[] = [];

    for (const j of jurisdictions) {
      const dataset = STATUTE_CATALOG[j];
      expect(dataset.jurisdictionCode).toBe(j);
      expect(dataset.jurisdictionName.trim().length).toBeGreaterThan(2);
      expect(dataset.statuteTitle.trim().length).toBeGreaterThan(5);
      expect(dataset.codification).toMatch(/(U\.S\.C\.|Code|Law|Stat\.|GBS|ILCS|C\.R\.S\.|Del\.)/i);
      expect(dataset.lastAudited).toMatch(ISO_DATE_RE);
      expect(dataset.officialSourceUrl).toMatch(/^https:\/\//);
      expect(() => new URL(dataset.officialSourceUrl)).not.toThrow();
      expect(dataset.rules.length).toBeGreaterThan(0);

      for (const rule of dataset.rules) {
        allCatalogRuleIds.push(rule.id);
        expect(rule.id).toMatch(/^[A-Z]{2,3}-[A-Z]+-\d{2}$/);
        expect(rule.category.trim().length).toBeGreaterThan(3);
        expect(rule.trapName.trim().length).toBeGreaterThan(5);
        expect(rule.severity).toMatch(/^(Unlawful|Watch|Standard)$/);
        expect(rule.statutoryCitation).toMatch(/(§|U\.S\.C\.|Code|GBS|ILCS|C\.R\.S\.|Del\.)/i);
        expect(rule.statuteSummary.trim().length).toBeGreaterThan(20);
        expect(rule.triggerPatterns.length).toBeGreaterThan(0);
        expect(rule.disputeTemplate.trim().length).toBeGreaterThan(20);

        const { positive, benign } = fixtures[rule.id];
        expect(
          matchesStatuteRule(rule, positive),
          `Expected statute rule ${rule.id} to match offending clause: ${positive}`,
        ).toBe(true);
        expect(
          matchesStatuteRule(rule, benign),
          `Expected statute rule ${rule.id} NOT to match benign/excepted clause: ${benign}`,
        ).toBe(false);
      }
    }

    expect(Object.keys(fixtures).sort()).toEqual(allCatalogRuleIds.sort());
  });
});
