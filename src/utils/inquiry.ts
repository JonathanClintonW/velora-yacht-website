/**
 * Inquiry submission.
 *
 * With NEXT_PUBLIC_INQUIRY_ENDPOINT configured, inquiries are POSTed as JSON
 * to that endpoint (your API route, form service or CRM webhook). Without it,
 * the site runs in demonstration mode: the inquiry is kept only in this
 * browser and the visitor is told clearly that nothing was sent.
 */
import type { InquiryData } from './validation';

export type SubmitResult = { mode: 'sent'; reference: string } | { mode: 'demo'; reference: string } | { mode: 'error'; message: string };

const OUTBOX_KEY = 'velora:inquiries';

export interface StoredInquiry extends InquiryData {
  reference: string;
  createdAt: number;
  sent: boolean;
}

export function inquiryEndpoint(): string | null {
  const v = process.env.NEXT_PUBLIC_INQUIRY_ENDPOINT;
  return v && /^https?:\/\//.test(v) ? v : null;
}

function reference(): string {
  return `VEL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function readOutbox(): StoredInquiry[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]') as StoredInquiry[];
  } catch {
    return [];
  }
}

function store(entry: StoredInquiry): void {
  const list = [entry, ...readOutbox()].slice(0, 30);
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
}

export function clearOutbox(): void {
  localStorage.removeItem(OUTBOX_KEY);
}

export async function submitInquiry(data: InquiryData): Promise<SubmitResult> {
  const ref = reference();
  const endpoint = inquiryEndpoint();
  if (!endpoint) {
    store({ ...data, reference: ref, createdAt: Date.now(), sent: false });
    return { mode: 'demo', reference: ref };
  }
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...data, reference: ref, submittedAt: new Date().toISOString(), source: 'velora-web' }),
    });
    if (!res.ok) return { mode: 'error', message: `The inquiry service responded with status ${res.status}. Please try again or email us directly.` };
    store({ ...data, reference: ref, createdAt: Date.now(), sent: true });
    return { mode: 'sent', reference: ref };
  } catch {
    return { mode: 'error', message: 'We could not reach the inquiry service. Please check your connection or email us directly.' };
  }
}

export function mailtoFor(data: InquiryData, to: string): string {
  const subject = `VELORA ${data.type} inquiry${data.yacht ? ` — ${data.yacht.toUpperCase()}` : ''}`;
  const details = [
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    data.phone && `Phone: ${data.phone}`,
    data.yacht && `Yacht: ${data.yacht.toUpperCase()}`,
    data.date && `Preferred date: ${data.date}`,
    data.guests && `Guests: ${data.guests}`,
    data.destination && `Destination: ${data.destination}`,
  ].filter((l): l is string => Boolean(l));
  // A blank line separates the details from the visitor's message.
  const body = data.message ? `${details.join('\n')}\n\n${data.message}` : details.join('\n');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
