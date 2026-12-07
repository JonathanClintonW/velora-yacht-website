/**
 * Inquiry form validation (pure, shared by the UI and tests).
 */
export type InquiryType = 'general' | 'brochure' | 'viewing' | 'demonstration' | 'charter';

export const INQUIRY_TYPES: { id: InquiryType; label: string; description: string }[] = [
  { id: 'general', label: 'Yacht inquiry', description: 'Questions about a model, ownership or availability.' },
  { id: 'brochure', label: 'Request a brochure', description: 'A specification brochure for one model.' },
  { id: 'viewing', label: 'Private viewing', description: 'A private appointment at a VELORA showroom.' },
  { id: 'demonstration', label: 'Schedule a demonstration', description: 'A guided virtual or sea-trial demonstration.' },
  { id: 'charter', label: 'Charter inquiry', description: 'Weekly charter of a VELORA yacht.' },
];

export interface InquiryData {
  type: InquiryType;
  name: string;
  email: string;
  phone: string;
  yacht: string;
  date: string;
  guests: string;
  destination: string;
  message: string;
  consent: boolean;
}

export type InquiryErrors = Partial<Record<keyof InquiryData, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\d\s.-]{6,20}$/;

export function emptyInquiry(type: InquiryType = 'general', yacht = ''): InquiryData {
  return { type, name: '', email: '', phone: '', yacht, date: '', guests: '', destination: '', message: '', consent: false };
}

export function requiresDate(type: InquiryType): boolean {
  return type === 'viewing' || type === 'demonstration' || type === 'charter';
}

export function validateInquiry(data: InquiryData, today = new Date()): InquiryErrors {
  const e: InquiryErrors = {};
  if (data.name.trim().length < 2) e.name = 'Please enter your full name.';
  else if (data.name.trim().length > 80) e.name = 'Please keep your name under 80 characters.';
  if (!EMAIL.test(data.email.trim())) e.email = 'Please enter a valid email address, for example name@example.com.';
  if (data.phone.trim() && !PHONE.test(data.phone.trim())) e.phone = 'Please enter a valid phone number or leave this field empty.';
  if ((data.type === 'brochure' || data.type === 'viewing' || data.type === 'charter') && !data.yacht) e.yacht = 'Please choose a yacht.';
  if (requiresDate(data.type)) {
    if (!data.date) e.date = 'Please choose a preferred date.';
    else {
      const d = new Date(`${data.date}T12:00:00`);
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (Number.isNaN(d.getTime())) e.date = 'Please enter a valid date.';
      else if (d < start) e.date = 'Please choose a date in the future.';
    }
  }
  if (data.type === 'charter') {
    const g = Number(data.guests);
    if (!Number.isInteger(g) || g < 1 || g > 36) e.guests = 'Please enter the number of guests (1–36).';
  }
  if (data.type === 'general' && data.message.trim().length < 10) e.message = 'Please tell us a little more (at least 10 characters).';
  if (data.message.length > 2000) e.message = 'Please keep your message under 2,000 characters.';
  if (!data.consent) e.consent = 'Please confirm you agree to be contacted about this request.';
  return e;
}
