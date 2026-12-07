import { describe, expect, it } from 'vitest';
import { mailtoFor, submitInquiry, readOutbox } from '@/utils/inquiry';
import { emptyInquiry, validateInquiry } from '@/utils/validation';

const today = new Date('2026-12-04T10:00:00');
const valid = { ...emptyInquiry('general'), name: 'Alex Morgan', email: 'alex@example.com', message: 'Interested in the G60 for next summer.', consent: true };

describe('inquiry validation', () => {
  it('accepts a complete general inquiry', () => {
    expect(validateInquiry(valid, today)).toEqual({});
  });

  it('reports missing and malformed fields', () => {
    const e = validateInquiry({ ...emptyInquiry('general'), email: 'not-an-email' }, today);
    expect(Object.keys(e).sort()).toEqual(['consent', 'email', 'message', 'name']);
  });

  it('requires a yacht and a future date for viewings', () => {
    const e = validateInquiry({ ...valid, type: 'viewing', date: '2026-12-01' }, today);
    expect(e.yacht).toBeTruthy();
    expect(e.date).toMatch(/future/);
    expect(validateInquiry({ ...valid, type: 'viewing', yacht: 'g60', date: '2027-01-15' }, today)).toEqual({});
  });

  it('validates charter guest counts', () => {
    const base = { ...valid, type: 'charter' as const, yacht: 'x85', date: '2027-06-01' };
    expect(validateInquiry({ ...base, guests: '0' }, today).guests).toBeTruthy();
    expect(validateInquiry({ ...base, guests: '12' }, today)).toEqual({});
  });

  it('rejects invalid phone numbers but allows an empty one', () => {
    expect(validateInquiry({ ...valid, phone: 'call me' }, today).phone).toBeTruthy();
    expect(validateInquiry({ ...valid, phone: '+44 20 7946 0000' }, today)).toEqual({});
  });
});

describe('inquiry delivery', () => {
  it('stores requests locally and reports demonstration mode without an endpoint', async () => {
    localStorage.clear();
    const result = await submitInquiry(valid);
    expect(result.mode).toBe('demo');
    const outbox = readOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.sent).toBe(false);
    expect(outbox[0]!.reference).toMatch(/^VEL-/);
  });

  it('builds a pre-filled email with only the provided details', () => {
    const url = mailtoFor({ ...valid, yacht: 'g60', phone: '' }, 'concierge@velora.example');
    const body = decodeURIComponent(url.split('body=')[1]!);
    expect(url.startsWith('mailto:concierge@velora.example?subject=')).toBe(true);
    expect(body).toContain('Yacht: G60');
    expect(body).not.toContain('Phone:');
    expect(body.endsWith(`

${valid.message}`)).toBe(true);
  });
});

