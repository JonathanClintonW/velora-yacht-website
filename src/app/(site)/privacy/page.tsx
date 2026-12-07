import { Cookie, Database, EyeOff, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import type { ReactNode } from 'react';
import ConceptNotice from '@/components/sections/editorial/ConceptNotice';
import ContinueReading from '@/components/sections/editorial/ContinueReading';
import CtaBand from '@/components/sections/editorial/CtaBand';
import PageIntro, { IntroFacts } from '@/components/sections/editorial/PageIntro';
import { ButtonLink } from '@/components/ui/Button';
import { SITE } from '@/data/site/site';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How the VELORA demonstration site handles your data: no cookies, no analytics and no third-party scripts. Preferences stay in your browser’s local storage.',
  alternates: { canonical: '/privacy/' },
};

const LAST_UPDATED = { iso: '2026-12-04', label: '4 December 2026' };

const linkClass = 'text-navy-900 underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700';

const CONTENTS = [
  { id: 'summary', title: 'In short' },
  { id: 'responsibility', title: 'Who is responsible' },
  { id: 'collection', title: 'What is collected' },
  { id: 'cookies', title: 'Cookies' },
  { id: 'third-parties', title: 'Analytics, third parties and fonts' },
  { id: 'browser-storage', title: 'What is stored in your browser' },
  { id: 'inquiries', title: 'Inquiry forms' },
  { id: 'sharing', title: 'Share links, downloads and screenshots' },
  { id: 'clearing', title: 'How to clear your data' },
  { id: 'rights', title: 'Your rights' },
  { id: 'changes', title: 'Changes to this policy' },
  { id: 'contact', title: 'Contact' },
] as const;

type SectionId = (typeof CONTENTS)[number]['id'];

const SUMMARY = [
  { icon: Cookie, title: 'No cookies', text: 'The site sets none, so there is nothing to consent to and no banner to dismiss.' },
  { icon: EyeOff, title: 'No analytics or tracking', text: 'No visitor counters, advertising pixels, fingerprinting or session recording.' },
  { icon: ShieldCheck, title: 'No third-party scripts', text: 'Every script, stylesheet and font is served from the site’s own address.' },
  { icon: Database, title: 'Your data stays with you', text: 'Preferences, favourites, designs and inquiries live in your browser’s local storage.' },
  { icon: Mail, title: 'Inquiries are not sent by default', text: 'Forms transmit nothing unless the site’s operator has configured an endpoint.' },
  { icon: Trash2, title: 'You remain in control', text: 'Everything can be cleared at any time, from the site or from your browser.' },
];

const STORAGE = [
  {
    key: 'velora:settings',
    purpose: 'Experience preferences',
    contents: 'Your choice of the full or lite 3D experience, graphics quality, motion preference, stable-deck and look settings, captions and the optional performance readout. Sound is deliberately never remembered: it always starts muted.',
  },
  {
    key: 'velora:favorites',
    purpose: 'Favourite yachts',
    contents: 'The model codes of the yachts you have marked as favourites, such as “g60”.',
  },
  {
    key: 'velora:configurator',
    purpose: 'Configurator designs',
    contents: 'Designs you have saved — the yacht, its materials, an optional name and a small preview image — together with your working draft for each yacht.',
  },
  {
    key: 'velora:walkthrough',
    purpose: 'Walkthrough progress',
    contents: 'The rooms you have visited aboard each yacht and your last position, so the deck plan can show where you left off.',
  },
  {
    key: 'velora:inquiries',
    purpose: 'Your inquiries',
    contents: 'Copies of your most recent inquiries (up to thirty), each with its reference number and whether it was sent, so you can find them again on the Saved page.',
  },
];

function PolicySection({ id, children }: { id: SectionId; children: ReactNode }) {
  const title = CONTENTS.find((c) => c.id === id)?.title ?? id;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t border-navy-900/10 py-12 first:border-t-0 first:pt-0 md:py-16">
      <h2 id={`${id}-title`} className="font-display text-3xl leading-tight font-light text-navy-900 md:text-4xl">
        {title}
      </h2>
      <div className="prose-velora mt-6 max-w-2xl text-base text-navy-700 md:text-[1.0625rem]">{children}</div>
    </section>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="bg-ivory-200 px-1.5 py-0.5 font-mono text-[0.85em] text-navy-900 [overflow-wrap:anywhere]">{children}</code>;
}

export default function PrivacyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Privacy Policy"
        title={
          <>
            Privacy, <em className="text-champagne-300 italic">plainly stated</em>
          </>
        }
        intro="This is a demonstration website for a fictional brand. It is built to collect as little about you as possible — and, unless its operator decides otherwise, nothing you do here ever leaves your browser."
        notice={
          <div className="space-y-6">
            <p className="text-sm text-ivory-200">
              Last updated <time dateTime={LAST_UPDATED.iso}>{LAST_UPDATED.label}</time>
            </p>
            <ConceptNotice />
          </div>
        }
        aside={
          <IntroFacts
            label="At a glance"
            facts={[
              { label: 'Cookies', value: 'None' },
              { label: 'Analytics', value: 'None' },
              { label: 'Third-party scripts', value: 'None' },
              { label: 'Accounts', value: 'None' },
            ]}
          />
        }
      />

      <div className="bg-ivory-50 text-navy-900">
        <div className="container-velora grid gap-12 py-20 md:py-28 lg:grid-cols-12 lg:gap-16">
          <nav aria-label="Contents" className="lg:col-span-4 xl:col-span-3">
            <div className="lg:sticky lg:top-28">
              <p className="eyebrow text-champagne-700">Contents</p>
              <ol className="mt-6 space-y-1 border-l border-navy-900/10">
                {CONTENTS.map((item, i) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`} className="-ml-px flex gap-3 border-l border-transparent py-1.5 pl-4 text-sm text-navy-700 hover:border-champagne-600 hover:text-navy-900">
                      <span aria-hidden="true" className="w-5 text-champagne-700 tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {item.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="min-w-0 lg:col-span-8 xl:col-span-8 xl:col-start-5">
            <PolicySection id="summary">
              <ul className="mt-2 grid gap-x-10 gap-y-8 sm:grid-cols-2">
                {SUMMARY.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex gap-4">
                    <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-champagne-700" strokeWidth={1.5} />
                    <span>
                      <strong className="block font-semibold text-navy-900">{title}.</strong>
                      <span className="mt-1 block text-sm leading-relaxed">{text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </PolicySection>

            <PolicySection id="responsibility">
              <p>
                VELORA is a fictional brand. This website is a demonstration of an immersive yacht showroom; it is not operated by a real yacht builder, broker or charter company, and nothing on it is an offer to sell or charter a yacht.
              </p>
              <p>
                Where this policy refers to “the operator”, it means whoever deploys and hosts this copy of the site. The contact address shown here, <a href={`mailto:${SITE.email}`} className={linkClass}>{SITE.email}</a>, is a placeholder: the{' '}
                <Code>.example</Code> domain is reserved for documentation and cannot receive email. Anyone running their own copy should replace it with a working address.
              </p>
            </PolicySection>

            <PolicySection id="collection">
              <p>
                By default, nothing. The site is delivered as static files: there are no accounts, no databases and no server-side code that receives information about you. Everything interactive — the 3D showroom, the walkthrough, the
                configurator, the deck plans and the Yacht Finder — runs entirely in your browser.
              </p>
              <p>
                To choose a sensible graphics quality, the 3D experiences assess your device’s capabilities (such as graphics support and screen size) locally. The result is used on the spot and never transmitted.
              </p>
              <p>
                Like any website, the server or hosting platform that delivers these files may keep routine access logs — typically your IP address, browser type, the pages requested and the time of each request — for security and reliability. Those
                logs are created by the host rather than by this site’s code, and are governed by the host’s own privacy policy.
              </p>
            </PolicySection>

            <PolicySection id="cookies">
              <p>This site does not set cookies — neither its own nor anyone else’s. Because nothing is stored for tracking or advertising, you will not see a cookie banner.</p>
              <p>
                The information kept in your browser’s local storage, described below, exists only to provide features you choose to use, such as remembering your settings, favourites and designs. It is read only by this site, in your browser.
              </p>
            </PolicySection>

            <PolicySection id="third-parties">
              <p>
                There are no analytics, advertising tags, social-media embeds, chat widgets, external maps or externally hosted libraries. While you browse, your browser talks only to the server hosting this site.
              </p>
              <h3 className="mt-10 mb-3 font-display text-2xl font-light text-navy-900">Fonts</h3>
              <p>
                The typefaces Cormorant Garamond and Manrope are self-hosted with <Code>next/font</Code>. They are downloaded once, when the site is built, and then served from the same address as every other file — so your browser never
                contacts Google Fonts or any other font service.
              </p>
              <h3 className="mt-10 mb-3 font-display text-2xl font-light text-navy-900">3D content</h3>
              <p>
                The yachts, their textures and their surroundings are generated in your browser by the site’s own code. No 3D models, images or
                environment maps are fetched from third-party servers.
              </p>
            </PolicySection>

            <PolicySection id="browser-storage">
              <p>
                Some features remember things between visits. They do so using your browser’s local storage, which stays on your device, is not sent with page requests (unlike cookies) and cannot be read by other websites. These are the only
                keys the site writes:
              </p>
              <dl className="mt-8 border-b border-navy-900/10">
                {STORAGE.map((entry) => (
                  <div key={entry.key} className="grid gap-2 border-t border-navy-900/10 py-6 sm:grid-cols-[13rem_1fr] sm:gap-8">
                    <dt>
                      <Code>{entry.key}</Code>
                    </dt>
                    <dd>
                      <span className="block font-semibold text-navy-900">{entry.purpose}</span>
                      <span className="mt-1 block text-sm leading-relaxed">{entry.contents}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-10 mb-3 font-display text-2xl font-light text-navy-900">Session storage</h3>
              <p>
                A single short-lived flag, <Code>velora:assessed</Code>, records that your device has already been assessed during the current visit, so the check is not repeated. It is discarded automatically when you close the tab.
                Developers may also enable a diagnostics overlay by adding a <Code>velora:debug</Code> entry themselves; the site never sets it on its own.
              </p>
            </PolicySection>

            <PolicySection id="inquiries">
              <p>
                The brochure, private viewing, demonstration, charter and general inquiry forms on the{' '}
                <Link href="/contact/" className={linkClass}>
                  contact page
                </Link>{' '}
                are working demonstrations. What happens when you submit one depends on how the site has been set up.
              </p>
              <h3 className="mt-10 mb-3 font-display text-2xl font-light text-navy-900">By default, nothing is sent</h3>
              <p>
                When no endpoint is configured — as in this demonstration — your inquiry is validated and kept only in your browser, under <Code>velora:inquiries</Code>. Nothing is transmitted to VELORA or to anyone else, and the confirmation
                message says so. If you then choose to open the inquiry as an email, your own email application creates a pre-filled message; it is sent only if you send it yourself.
              </p>
              <h3 className="mt-10 mb-3 font-display text-2xl font-light text-navy-900">If the operator configures an endpoint</h3>
              <p>
                An operator can set the <Code>NEXT_PUBLIC_INQUIRY_ENDPOINT</Code> environment variable when building the site. Submissions are then sent as JSON, in an HTTP <Code>POST</Code> request, to that address — typically the
                operator’s own email service, CRM or database. The request contains the details you enter (inquiry type, name, email address, optional telephone number, yacht of interest, preferred date, number of guests, destination and
                message, together with your consent), plus a reference number and the time of submission.
              </p>
              <p>
                In that case the operator receives your inquiry and is responsible for handling it under their own privacy policy. Because the variable is fixed when the site is built, whether a particular copy of the site sends inquiries is
                decided when it is published — and the form tells you which mode it is in before you submit.
              </p>
            </PolicySection>

            <PolicySection id="sharing">
              <p>
                Configurator share links write your chosen yacht, materials and optional name into the link itself. Nothing is stored on a server: whoever you send the link to sees the design because it is encoded in the address.
              </p>
              <p>Specification sheets, brochures, configuration summaries and screenshots are all generated in your browser and saved directly to your device.</p>
            </PolicySection>

            <PolicySection id="clearing">
              <ol className="mt-2 space-y-6">
                <li className="grid grid-cols-[2.5rem_1fr]">
                  <span aria-hidden="true" className="font-display text-2xl leading-none text-champagne-700">
                    01
                  </span>
                  <span>
                    <strong className="font-semibold text-navy-900">On this site.</strong> The{' '}
                    <Link href="/saved/" className={linkClass}>
                      Saved
                    </Link>{' '}
                    page lists your favourites, saved designs and stored inquiries, and lets you remove favourites, delete designs and clear inquiries.
                  </span>
                </li>
                <li className="grid grid-cols-[2.5rem_1fr]">
                  <span aria-hidden="true" className="font-display text-2xl leading-none text-champagne-700">
                    02
                  </span>
                  <span>
                    <strong className="font-semibold text-navy-900">Everything at once.</strong> Open your browser’s privacy or site settings for this address and delete its stored data — often labelled “Cookies and site data”. Local
                    storage is removed along with it.
                  </span>
                </li>
                <li className="grid grid-cols-[2.5rem_1fr]">
                  <span aria-hidden="true" className="font-display text-2xl leading-none text-champagne-700">
                    03
                  </span>
                  <span>
                    <strong className="font-semibold text-navy-900">Key by key.</strong> In your browser’s developer tools, open the Application or Storage panel, choose Local Storage and delete any of the <Code>velora:</Code> entries
                    listed above.
                  </span>
                </li>
                <li className="grid grid-cols-[2.5rem_1fr]">
                  <span aria-hidden="true" className="font-display text-2xl leading-none text-champagne-700">
                    04
                  </span>
                  <span>
                    <strong className="font-semibold text-navy-900">Leave no trace.</strong> In a private or incognito window, local storage is discarded automatically when the window is closed.
                  </span>
                </li>
              </ol>
            </PolicySection>

            <PolicySection id="rights">
              <p>
                Because this site does not collect personal data by default, there is normally nothing held about you to access, correct or erase — it is already in your hands, in your browser.
              </p>
              <p>
                If an operator has configured an inquiry endpoint, data protection laws such as the UK GDPR and the EU General Data Protection Regulation may give you rights over the information you sent them, including access, correction and
                erasure. Please contact that operator directly.
              </p>
            </PolicySection>

            <PolicySection id="changes">
              <p>
                If the way this site handles information changes, this page will be updated and its date revised. This policy was last updated on <time dateTime={LAST_UPDATED.iso}>{LAST_UPDATED.label}</time>.
              </p>
            </PolicySection>

            <PolicySection id="contact">
              <p>
                Questions about this policy can be addressed to{' '}
                <a href={`mailto:${SITE.email}`} className={linkClass}>
                  {SITE.email}
                </a>{' '}
                — a placeholder address, as explained above. For everything else, the{' '}
                <Link href="/contact/?type=general" className={linkClass}>
                  general inquiry form
                </Link>{' '}
                works in the demonstration mode described in this policy.
              </p>
            </PolicySection>
          </div>
        </div>
      </div>

      <ContinueReading current="/privacy/" title="Discover VELORA" />

      <CtaBand
        id="privacy-cta"
        eyebrow="Explore freely"
        title="Nothing to accept. Nothing to sign in to."
        text="Step back into the collection whenever you are ready — your preferences will be waiting in your browser, and nowhere else."
      >
        <ButtonLink href="/yachts/" size="lg">
          View the collection
        </ButtonLink>
        <ButtonLink href="/showroom/" variant="secondary" size="lg">
          Enter the showroom
        </ButtonLink>
      </CtaBand>
    </>
  );
}
