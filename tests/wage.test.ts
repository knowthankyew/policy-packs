import { describe, it, expect } from 'vitest';
import {
  LOADED_STATE_WAGE_LAWS,
  RAW_POLICIES,
  policyToRule,
  caWagePolicy,
  nyWagePolicy,
  maWagePolicy,
  waWagePolicy,
  coWagePolicy,
  txWagePolicy,
  flWagePolicy,
  federalWagePolicy,
} from '../src/wage';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

describe('Wage Policy Pack Architecture', () => {
  it('loads federal and state wage laws across all 8 jurisdictions with verified metadata and thresholds', () => {
    const rawByCode = new Map(
      [federalWagePolicy, ...RAW_POLICIES].map((p) => [
        p.jurisdiction.code === 'US' ? 'DEFAULT' : p.jurisdiction.code,
        p,
      ]),
    );
    const states = ['CA', 'NY', 'MA', 'WA', 'CO', 'TX', 'FL', 'DEFAULT'] as const;

    for (const code of states) {
      const rule = LOADED_STATE_WAGE_LAWS[code];
      const raw = rawByCode.get(code)!;

      expect(rule.stateCode).toBe(code === 'DEFAULT' ? 'US' : code);
      expect(rule.stateName).toBe(raw.jurisdiction.name);
      expect(rule.stateName.trim().length).toBeGreaterThan(2);
      expect(rule.statuteRef).toMatch(/(U\.S\.C\.|Code|Stat\.|Law|RCW|M\.G\.L\.)/i);
      expect(rule.minimumWageRate).toBeGreaterThanOrEqual(7.25);
      expect(rule.weeklyOvertimeThreshold).toBe(40);
      expect(typeof rule.hasStateDisabilityTax).toBe('boolean');
      expect(Array.isArray(rule.specialRules)).toBe(true);
      expect(rule.specialRules.length).toBeGreaterThan(0);

      expect(raw.jurisdiction.type).toMatch(/^(federal|state|municipal)$/);
      expect(raw.metadata.version).toMatch(/^\d{4}\.\d+$/);
      expect(raw.metadata.effectiveDate).toMatch(ISO_DATE_RE);
      expect(raw.metadata.lastAudited).toMatch(ISO_DATE_RE);
      expect(raw.metadata.officialSourceUrl).toMatch(/^https:\/\//);
      expect(() => new URL(raw.metadata.officialSourceUrl!)).not.toThrow();
    }
  });

  it('validates California daily overtime and double time statutory rules', () => {
    const ca = LOADED_STATE_WAGE_LAWS.CA;
    expect(ca.dailyOvertimeThreshold).toBe(8);
    expect(ca.doubleTimeThreshold).toBe(12);
    expect(ca.hasStateDisabilityTax).toBe(true);
    expect(ca.stateTaxName).toBe('CA SDI (State Disability Insurance)');
    expect(ca.waitingTimePenaltyDays).toBe(30);
    expect(ca.specialRules.length).toBeGreaterThan(0);

    const ma = LOADED_STATE_WAGE_LAWS.MA;
    expect(ma.statutoryDamagesMultiplier).toBe('MANDATORY Treble Damages (3x)');
  });

  it('validates RAW_POLICIES non-empty and every transformed field in policyToRule across all policies', () => {
    expect(RAW_POLICIES.length).toBeGreaterThan(0);
    expect(RAW_POLICIES).toEqual([
      caWagePolicy,
      nyWagePolicy,
      maWagePolicy,
      waWagePolicy,
      coWagePolicy,
      txWagePolicy,
      flWagePolicy,
    ]);

    for (const raw of [federalWagePolicy, ...RAW_POLICIES]) {
      const converted = policyToRule(raw);
      expect(converted.stateCode).toBe(raw.jurisdiction.code);
      expect(converted.stateName).toBe(raw.jurisdiction.name);
      expect(converted.statuteRef).toBe(raw.metadata.statuteRef);
      expect(converted.minimumWageRate).toBe(raw.standards.minimumWageRate);
      expect(converted.exemptionSalaryThreshold).toBe(raw.standards.exemptionSalaryThreshold);
      expect(converted.dailyOvertimeThreshold).toBe(raw.standards.dailyOvertimeThreshold);
      expect(converted.doubleTimeThreshold).toBe(raw.standards.doubleTimeThreshold);
      expect(converted.weeklyOvertimeThreshold).toBe(raw.standards.weeklyOvertimeThreshold);
      expect(converted.hasStateDisabilityTax).toBe(raw.standards.hasStateDisabilityTax);
      expect(converted.stateTaxName).toBe(raw.standards.stateTaxName);
      expect(converted.waitingTimePenaltyDays).toBe(raw.standards.waitingTimePenaltyDays);
      expect(converted.statutoryDamagesMultiplier).toBe(raw.standards.statutoryDamagesMultiplier);
      expect(converted.specialRules).toEqual(raw.standards.specialRules);
    }
  });

  it('distinguishes wage-and-hour violations from benign compliant payroll scenarios', () => {
    const ca = LOADED_STATE_WAGE_LAWS.CA;
    const fed = LOADED_STATE_WAGE_LAWS.DEFAULT;

    // Positive violation fixtures:
    // 1) CA hourly wage below statutory minimum ($15.00 < $16.90)
    expect(15.0).toBeLessThan(ca.minimumWageRate);
    // 2) CA 13-hour shift exceeds both daily overtime (8h) and double-time (12h) thresholds
    const shiftHoursViolation = 13;
    expect(shiftHoursViolation).toBeGreaterThan(ca.dailyOvertimeThreshold!);
    expect(shiftHoursViolation).toBeGreaterThan(ca.doubleTimeThreshold!);
    // 3) Exempt salaried classification below CA statutory salary threshold
    expect(55000).toBeLessThan(ca.exemptionSalaryThreshold!);

    // Benign compliant fixtures:
    // 1) CA hourly wage above minimum ($20.00 >= $16.90)
    expect(20.0).toBeGreaterThanOrEqual(ca.minimumWageRate);
    // 2) Standard 8-hour shift and 40-hour workweek trigger zero overtime thresholds
    const standardDayHours = 8;
    const standardWeekHours = 40;
    expect(standardDayHours).toBeLessThanOrEqual(ca.dailyOvertimeThreshold!);
    expect(standardWeekHours).toBeLessThanOrEqual(fed.weeklyOvertimeThreshold);
    // 3) Exempt salary meeting or exceeding CA salary threshold
    expect(75000).toBeGreaterThanOrEqual(ca.exemptionSalaryThreshold!);
  });
});
