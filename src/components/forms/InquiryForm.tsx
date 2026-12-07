'use client';
/**
 * Inquiry, brochure, private viewing, demonstration and charter requests.
 * Accessible labels, inline errors linked with aria-describedby, an error
 * summary that receives focus, and an honest demo mode without a backend.
 */
import { useId, useMemo, useRef, useState } from 'react';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { buttonClass } from '@/components/ui/Button';
import { SITE } from '@/data/site/site';
import { YACHT_LIST, YACHTS, isYachtSlug } from '@/data/yachts';
import { mailtoFor, submitInquiry, type SubmitResult } from '@/utils/inquiry';
import { emptyInquiry, INQUIRY_TYPES, requiresDate, validateInquiry, type InquiryData, type InquiryErrors, type InquiryType } from '@/utils/validation';
import { downloadText, specificationSheetHtml } from '@/utils/exportSummary';
import { cn } from '@/utils/cn';

const DESTINATIONS = ['Mediterranean', 'Riviera & Monaco', 'Caribbean & tropical islands', 'Norwegian fjords', 'Open-ocean passage', 'Flexible'];

export default function InquiryForm() {
  const [data, setData] = useState<InquiryData>(() => emptyInquiry('general', ''));
  // Pre-select the request type and yacht from links such as /contact/?type=charter&yacht=g60.
  // The form is pre-rendered with defaults and adjusted once the URL is known.
  const search = useLocationSearch();
  const [appliedSearch, setAppliedSearch] = useState('');
  if (search !== appliedSearch) {
    setAppliedSearch(search);
    const params = new URLSearchParams(search);
    const type = INQUIRY_TYPES.find((t) => t.id === params.get('type'))?.id as InquiryType | undefined;
    const yacht = params.get('yacht');
    setData((d) => ({ ...d, type: type ?? d.type, yacht: isYachtSlug(yacht) ? yacht : d.yacht }));
  }
  const [errors, setErrors] = useState<InquiryErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const id = useId();
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const set = <K extends keyof InquiryData>(key: K, value: InquiryData[K]) => {
    setData((d) => ({ ...d, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateInquiry(data);
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setSubmitting(true);
    const r = await submitInquiry(data);
    setSubmitting(false);
    setResult(r);
  };

  const field = (name: keyof InquiryData) => ({
    id: `${id}-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined,
  });
  const error = (name: keyof InquiryData) =>
    errors[name] ? (
      <p id={`${id}-${name}-error`} className="mt-1.5 text-sm text-[#a23b3b]">
        {errors[name]}
      </p>
    ) : null;

  if (result && result.mode !== 'error') {
    const yacht = isYachtSlug(data.yacht) ? YACHTS[data.yacht] : null;
    return (
      <div className="border border-navy-900/10 bg-white p-8" role="status" aria-live="polite">
        <p className="eyebrow text-champagne-700">Reference {result.reference}</p>
        {result.mode === 'sent' ? (
          <>
            <h2 className="mt-3 font-display text-4xl text-navy-900">Thank you — your request has been sent</h2>
            <p className="mt-4 text-navy-700">A member of the VELORA team will reply to {data.email}.</p>
          </>
        ) : (
          <>
            <h2 className="mt-3 font-display text-4xl text-navy-900">Saved in demonstration mode</h2>
            <p className="mt-4 text-navy-700">
              This website has no inquiry backend configured, so <strong>nothing has been sent</strong>. Your request is stored only in this browser (see “Saved” in the header). To contact the fictional VELORA team anyway, you can open a pre-filled email.
            </p>
            <a href={mailtoFor(data, SITE.email)} className={cn(buttonClass('light', 'md'), 'mt-6')}>
              Open as email
            </a>
          </>
        )}
        {data.type === 'brochure' && yacht && (
          <button type="button" className={cn(buttonClass('outline-dark', 'md'), 'mt-6 ml-0 sm:ml-3')} onClick={() => downloadText(specificationSheetHtml(yacht, window.location.origin + `/yachts/${yacht.slug}/`), `velora-${yacht.slug}-brochure.html`)}>
            Download the {yacht.model} specification now
          </button>
        )}
        <button
          type="button"
          className="mt-8 block text-sm text-navy-600 underline"
          onClick={() => {
            setResult(null);
            setData(emptyInquiry(data.type, data.yacht));
          }}
        >
          Send another request
        </button>
      </div>
    );
  }

  const errorList = Object.entries(errors).filter(([, v]) => v) as [keyof InquiryData, string][];

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8" aria-describedby={`${id}-mode`}>
      <fieldset>
        <legend className="field-label text-navy-800">Type of request</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {INQUIRY_TYPES.map((t) => (
            <label key={t.id} className={cn('cursor-pointer border p-4 transition-colors', data.type === t.id ? 'border-navy-900 bg-white' : 'border-navy-900/15 hover:border-navy-900/40')}>
              <input type="radio" name="type" value={t.id} checked={data.type === t.id} onChange={() => set('type', t.id)} className="sr-only" />
              <span className="block font-semibold text-navy-900">{t.label}</span>
              <span className="mt-1 block text-xs text-navy-600">{t.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {errorList.length > 0 && (
        <div ref={summary} tabIndex={-1} className="border-l-4 border-[#a23b3b] bg-[#a23b3b]/5 p-4 outline-none" role="alert">
          <p className="font-semibold text-navy-900">Please correct {errorList.length === 1 ? 'one field' : `${errorList.length} fields`}:</p>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {errorList.map(([k, v]) => (
              <li key={k}>
                <a href={`#${id}-${k}`} className="text-[#a23b3b] underline">
                  {v}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <label className="field-label text-navy-800" htmlFor={`${id}-name`}>
            Full name <span aria-hidden>*</span>
          </label>
          <input className="field-input" autoComplete="name" value={data.name} onChange={(e) => set('name', e.target.value)} required {...field('name')} />
          {error('name')}
        </div>
        <div>
          <label className="field-label text-navy-800" htmlFor={`${id}-email`}>
            Email <span aria-hidden>*</span>
          </label>
          <input className="field-input" type="email" autoComplete="email" value={data.email} onChange={(e) => set('email', e.target.value)} required {...field('email')} />
          {error('email')}
        </div>
        <div>
          <label className="field-label text-navy-800" htmlFor={`${id}-phone`}>
            Phone <span className="font-normal tracking-normal normal-case">(optional)</span>
          </label>
          <input className="field-input" type="tel" autoComplete="tel" value={data.phone} onChange={(e) => set('phone', e.target.value)} {...field('phone')} />
          {error('phone')}
        </div>
        <div>
          <label className="field-label text-navy-800" htmlFor={`${id}-yacht`}>
            Yacht {data.type !== 'general' && data.type !== 'demonstration' && <span aria-hidden>*</span>}
          </label>
          <select className="field-input" value={data.yacht} onChange={(e) => set('yacht', e.target.value)} {...field('yacht')}>
            <option value="">{data.type === 'general' || data.type === 'demonstration' ? 'Any / not sure yet' : 'Choose a yacht'}</option>
            {YACHT_LIST.map((y) => (
              <option key={y.slug} value={y.slug}>
                {y.name} — {y.category}
              </option>
            ))}
          </select>
          {error('yacht')}
        </div>
        {requiresDate(data.type) && (
          <div>
            <label className="field-label text-navy-800" htmlFor={`${id}-date`}>
              {data.type === 'charter' ? 'Charter start date' : 'Preferred date'} <span aria-hidden>*</span>
            </label>
            <input className="field-input" type="date" min={today} value={data.date} onChange={(e) => set('date', e.target.value)} {...field('date')} />
            {error('date')}
          </div>
        )}
        {data.type === 'charter' && (
          <>
            <div>
              <label className="field-label text-navy-800" htmlFor={`${id}-guests`}>
                Guests <span aria-hidden>*</span>
              </label>
              <input className="field-input" type="number" inputMode="numeric" min={1} max={36} value={data.guests} onChange={(e) => set('guests', e.target.value)} {...field('guests')} />
              {error('guests')}
            </div>
            <div className="md:col-span-2">
              <label className="field-label text-navy-800" htmlFor={`${id}-destination`}>
                Destination
              </label>
              <select className="field-input" value={data.destination} onChange={(e) => set('destination', e.target.value)} {...field('destination')}>
                <option value="">Flexible</option>
                {DESTINATIONS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className="md:col-span-2">
          <label className="field-label text-navy-800" htmlFor={`${id}-message`}>
            Message {data.type === 'general' && <span aria-hidden>*</span>}
          </label>
          <textarea className="field-input min-h-36" value={data.message} onChange={(e) => set('message', e.target.value)} maxLength={2000} {...field('message')} />
          {error('message')}
        </div>
      </div>

      <div>
        <label className="flex items-start gap-3 text-sm text-navy-800" htmlFor={`${id}-consent`}>
          <input type="checkbox" className="mt-1 size-4 accent-navy-900" checked={data.consent} onChange={(e) => set('consent', e.target.checked)} {...field('consent')} />
          <span>
            I agree to be contacted about this request. See the{' '}
            <a href="/privacy/" className="underline">
              privacy policy
            </a>
            . <span aria-hidden>*</span>
          </span>
        </label>
        {error('consent')}
      </div>

      {result?.mode === 'error' && (
        <p role="alert" className="border-l-4 border-[#a23b3b] bg-[#a23b3b]/5 p-4 text-sm text-navy-900">
          {result.message}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={submitting} className={buttonClass('light', 'lg')}>
          {submitting ? 'Sending…' : 'Send request'}
        </button>
        <p id={`${id}-mode`} className="text-xs text-navy-600">
          {process.env.NEXT_PUBLIC_INQUIRY_ENDPOINT ? 'Your request will be sent securely to the VELORA team.' : 'Demonstration mode: no backend is configured, so requests are stored only in your browser and never sent.'}
        </p>
      </div>
    </form>
  );
}
