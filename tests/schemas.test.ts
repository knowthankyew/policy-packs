import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

type JsonSchema = {
  $schema?: string;
  title?: string;
  description?: string;
  type?: string | string[];
  required?: string[];
  properties?: Record<string, JsonSchema>;
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema | JsonSchema[];
  minItems?: number;
  maxItems?: number;
  enum?: unknown[];
  pattern?: string;
  format?: string;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  maxLength?: number;
  oneOf?: JsonSchema[];
};

const DRAFT_07_META_URI = 'http://json-schema.org/draft-07/schema#';

function getJsonType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function matchesType(value: unknown, expected: string): boolean {
  const actual = getJsonType(value);
  if (expected === 'number') {
    return actual === 'number' || actual === 'integer';
  }
  return actual === expected;
}

function isValidIsoCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

function isValidUri(value: string): boolean {
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol.length > 1;
  } catch {
    return false;
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => deepEqual(item, b[idx]));
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => Object.prototype.hasOwnProperty.call(objB, k) && deepEqual(objA[k], objB[k]));
}

export function validateDraft07(
  schema: JsonSchema,
  value: unknown,
  path = '$',
): string[] {
  const errors: string[] = [];

  if (schema.oneOf) {
    const branchErrors = schema.oneOf.map((branch, idx) => ({
      idx,
      errs: validateDraft07(branch, value, path),
    }));
    const passing = branchErrors.filter((b) => b.errs.length === 0);
    if (passing.length === 0) {
      const details = branchErrors
        .map((b) => `branch[${b.idx}]: ${b.errs.slice(0, 3).join('; ')}`)
        .join(' | ');
      errors.push(`${path}: failed oneOf (matched 0 of ${schema.oneOf.length} schemas) [${details}]`);
    } else if (passing.length > 1) {
      errors.push(
        `${path}: failed oneOf (matched ${passing.length} schemas: branches ${passing.map((b) => b.idx).join(', ')}; expected exactly 1)`,
      );
    }
  }

  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!allowed.some((t) => matchesType(value, t))) {
      errors.push(`${path}: expected type ${allowed.join(' | ')}, got ${getJsonType(value)}`);
      return errors;
    }
  }

  if (schema.enum !== undefined) {
    if (!schema.enum.some((candidate) => deepEqual(candidate, value))) {
      errors.push(`${path}: value ${JSON.stringify(value)} is not in enum [${schema.enum.map((e) => JSON.stringify(e)).join(', ')}]`);
    }
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${path}: string length ${value.length} < minLength ${schema.minLength}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${path}: string length ${value.length} > maxLength ${schema.maxLength}`);
    }
    if (schema.pattern !== undefined) {
      const rx = new RegExp(schema.pattern);
      if (!rx.test(value)) {
        errors.push(`${path}: string ${JSON.stringify(value)} does not match pattern /${schema.pattern}/`);
      }
    }
    if (schema.format !== undefined) {
      if (schema.format === 'date' && !isValidIsoCalendarDate(value)) {
        errors.push(`${path}: string ${JSON.stringify(value)} is not a valid ISO YYYY-MM-DD date`);
      } else if (schema.format === 'uri' && !isValidUri(value)) {
        errors.push(`${path}: string ${JSON.stringify(value)} is not a valid URI`);
      }
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${path}: ${value} < minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${path}: ${value} > maximum ${schema.maximum}`);
    }
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      errors.push(`${path}: ${value} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    }
    if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) {
      errors.push(`${path}: ${value} >= exclusiveMaximum ${schema.exclusiveMaximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${path}: array length ${value.length} < minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${path}: array length ${value.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.items !== undefined) {
      if (Array.isArray(schema.items)) {
        for (let i = 0; i < Math.min(value.length, schema.items.length); i++) {
          errors.push(...validateDraft07(schema.items[i], value[i], `${path}[${i}]`));
        }
      } else {
        for (let i = 0; i < value.length; i++) {
          errors.push(...validateDraft07(schema.items, value[i], `${path}[${i}]`));
        }
      }
    }
  }

  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;

    if (schema.required) {
      for (const reqKey of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(obj, reqKey) || obj[reqKey] === undefined) {
          errors.push(`${path}: missing required property '${reqKey}'`);
        }
      }
    }

    const declaredProps = schema.properties ?? {};
    for (const [key, propVal] of Object.entries(obj)) {
      if (Object.prototype.hasOwnProperty.call(declaredProps, key)) {
        errors.push(...validateDraft07(declaredProps[key], propVal, `${path}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${path}: unexpected additional property '${key}'`);
      } else if (typeof schema.additionalProperties === 'object' && schema.additionalProperties !== null) {
        errors.push(...validateDraft07(schema.additionalProperties, propVal, `${path}.${key}`));
      }
    }
  }

  return errors;
}

describe('JSON Schema Conformance & Validation', () => {
  const schemasDir = resolve(import.meta.dirname, '../schemas');
  const domains = ['subscriptions', 'tenancy', 'healthcare', 'wage', 'warranties'] as const;

  it('verifies all 5 domain JSON Schemas exist and declare valid JSON Schema Draft-07 metadata', () => {
    for (const domain of domains) {
      const fullPath = resolve(schemasDir, `${domain}.schema.json`);
      const parsed = JSON.parse(readFileSync(fullPath, 'utf-8')) as JsonSchema;
      expect(parsed.$schema).toBe(DRAFT_07_META_URI);
      expect(typeof parsed.title).toBe('string');
      expect(parsed.title!.trim().length).toBeGreaterThan(0);
      expect(typeof parsed.description).toBe('string');
      expect(parsed.description!.trim().length).toBeGreaterThan(0);
      expect(parsed.type !== undefined || Array.isArray(parsed.oneOf)).toBe(true);
    }
  });

  it('validates EVERY JSON data file across all 5 domains against its matching Draft-07 schema', () => {
    let totalFilesValidated = 0;

    for (const domain of domains) {
      const schemaPath = resolve(schemasDir, `${domain}.schema.json`);
      const schema = JSON.parse(readFileSync(schemaPath, 'utf-8')) as JsonSchema;
      const dataDir = resolve(import.meta.dirname, `../src/${domain}/data`);
      const files = readdirSync(dataDir)
        .filter((f) => f.endsWith('.json'))
        .sort();

      expect(files.length).toBeGreaterThan(0);

      for (const file of files) {
        const data = JSON.parse(readFileSync(resolve(dataDir, file), 'utf-8')) as Record<string, unknown>;
        const errors = validateDraft07(schema, data, `${domain}/${file}`);
        expect(errors).toEqual([]);
        totalFilesValidated++;

        if (domain === 'subscriptions') {
          if (typeof data.packId === 'string') {
            expect(typeof data.name).toBe('string');
            expect(Array.isArray(data.rules)).toBe(true);
          } else if (typeof data.jurisdictionCode === 'string') {
            expect(typeof data.statuteTitle).toBe('string');
            expect(Array.isArray(data.rules)).toBe(true);
          } else {
            expect.fail(`Unrecognized subscription data file shape in subscriptions/${file}`);
          }
        }
      }
    }

    expect(totalFilesValidated).toBe(41);
  });

  it('rejects invalid fixtures (missing required fields, bad enum, bad pattern/date, bad uri, empty minItems, additionalProperties, ambiguous oneOf)', () => {
    const tenancySchema = JSON.parse(readFileSync(resolve(schemasDir, 'tenancy.schema.json'), 'utf-8')) as JsonSchema;
    const subSchema = JSON.parse(readFileSync(resolve(schemasDir, 'subscriptions.schema.json'), 'utf-8')) as JsonSchema;
    const healthcareSchema = JSON.parse(readFileSync(resolve(schemasDir, 'healthcare.schema.json'), 'utf-8')) as JsonSchema;
    const warrantiesSchema = JSON.parse(readFileSync(resolve(schemasDir, 'warranties.schema.json'), 'utf-8')) as JsonSchema;

    const validTenancy = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../src/tenancy/data/CA.json'), 'utf-8'),
    );

    // 1. Missing required field
    const missingRequired = structuredClone(validTenancy);
    delete missingRequired.lastAudited;
    expect(validateDraft07(tenancySchema, missingRequired).some((e) => e.includes("missing required property 'lastAudited'"))).toBe(true);

    // 2. Invalid enum value
    const badEnum = structuredClone(validTenancy);
    badEnum.rules[0].severity = 'IllegalForever';
    expect(validateDraft07(tenancySchema, badEnum).some((e) => e.includes('not in enum'))).toBe(true);

    // 3. Invalid pattern
    const badPatternDate = structuredClone(validTenancy);
    badPatternDate.lastAudited = '09/01/2026';
    expect(validateDraft07(tenancySchema, badPatternDate).some((e) => e.includes('does not match pattern'))).toBe(true);

    // 4. Invalid URI format
    const badUri = structuredClone(validTenancy);
    badUri.officialSourceUrl = 'not-a-valid-uri';
    expect(validateDraft07(tenancySchema, badUri).some((e) => e.includes('not a valid URI'))).toBe(true);

    // 5. Invalid calendar date format (e.g. Feb 30)
    const validHealthcare = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../src/healthcare/data/CA.json'), 'utf-8'),
    );
    const badCalendarDate = structuredClone(validHealthcare);
    badCalendarDate.metadata.lastAudited = '2026-02-30';
    expect(validateDraft07(healthcareSchema, badCalendarDate).some((e) => e.includes('not a valid ISO YYYY-MM-DD date'))).toBe(true);

    // 6. Violated minItems in subscriptions patterns
    const validSubPack = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../src/subscriptions/data/us-federal.json'), 'utf-8'),
    );
    const emptyPatterns = structuredClone(validSubPack);
    emptyPatterns.rules[0].patterns = [];
    expect(validateDraft07(subSchema, emptyPatterns).some((e) => e.includes('minItems'))).toBe(true);

    // 7. Unrecognized shape fails oneOf cleanly
    const unrecognizedShape = { foo: 'bar', rules: [] };
    expect(validateDraft07(subSchema, unrecognizedShape).some((e) => e.includes('failed oneOf (matched 0'))).toBe(true);

    // 8. Additional property rejected on strict state warranty schema
    const validWarrantyState = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../src/warranties/data/CA.json'), 'utf-8'),
    );
    const extraProp = { ...structuredClone(validWarrantyState), rogueField: true };
    expect(validateDraft07(warrantiesSchema, extraProp).some((e) => e.includes("unexpected additional property 'rogueField'"))).toBe(true);

    // 9. Ambiguous oneOf (matching >1 branch) fails
    const ambiguousSchema: JsonSchema = {
      oneOf: [
        { type: 'object', required: ['a'] },
        { type: 'object', required: ['b'] },
      ],
    };
    expect(validateDraft07(ambiguousSchema, { a: 1, b: 2 }).some((e) => e.includes('matched 2 schemas'))).toBe(true);
  });
});
