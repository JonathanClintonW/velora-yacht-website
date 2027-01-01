'use client';
import { Trash2 } from 'lucide-react';
import Link from '@/components/ui/AppLink';
import { useSyncExternalStore } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { YACHTS } from '@/data/yachts';
import { useConfigurator } from '@/stores/configurator';
import { useFavorites } from '@/stores/favorites';
import { configurationToSearch } from '@/utils/configCodec';
import { clearOutbox, readOutbox, type StoredInquiry } from '@/utils/inquiry';
import { FavoriteButton } from './YachtActions';

const EMPTY: StoredInquiry[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedList: StoredInquiry[] = EMPTY;

function subscribeOutbox(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
}

function notifyOutbox() {
  for (const cb of listeners) cb();
}

function outboxSnapshot(): StoredInquiry[] {
  const raw = localStorage.getItem('velora:inquiries');
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedList = raw ? readOutbox() : EMPTY;
  }
  return cachedList;
}

const emptyOutbox = () => EMPTY;

export default function SavedItems() {
  const favorites = useFavorites((s) => s.slugs);
  const saved = useConfigurator((s) => s.saved);
  const remove = useConfigurator((s) => s.removeSaved);
  const outbox = useSyncExternalStore(subscribeOutbox, outboxSnapshot, emptyOutbox);
  return (
    <div className="space-y-16 md:space-y-20">
      <section aria-labelledby="fav" className={ROW}>
        <SectionHeading id="fav" title="Favourite yachts" count={favorites.length} />
        <div className={BODY}>
          {favorites.length === 0 ? (
            <Empty text="Use the heart beside any yacht to keep it here, ready to compare or revisit." href="/yachts/" action="Browse the collection" />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {favorites.map((slug) => (
                <li key={slug} className="flex items-center justify-between gap-3 border border-navy-900/10 bg-white p-5">
                  <div>
                    <p className="font-display text-2xl">{YACHTS[slug].name}</p>
                    <p className="text-sm text-navy-600">{YACHTS[slug].tagline}</p>
                  </div>
                  <div className="flex gap-2">
                    <Link className={buttonClass('light', 'sm')} href={`/yachts/${slug}/`} aria-label={`View ${YACHTS[slug].name}`}>
                      View
                    </Link>
                    <FavoriteButton slug={slug} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {favorites.length >= 2 && (
            <Link className={`${buttonClass('outline-dark', 'sm')} mt-4`} href={`/compare/?y=${favorites.slice(0, 3).join(',')}`}>
              Compare favourites
            </Link>
          )}
        </div>
      </section>
      <section aria-labelledby="designs" className={ROW}>
        <SectionHeading id="designs" title="Saved designs" count={saved.length} />
        <div className={BODY}>
          {saved.length === 0 ? (
            <Empty text="Materials and finishes you save in the configurator are kept here, ready to reopen exactly as you left them." href="/configurator/" action="Open the configurator" />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {saved.map((s) => (
                <li key={s.id} className="flex items-center gap-4 border border-navy-900/10 bg-white p-4">
                  {s.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.thumbnail} alt="" width={120} height={68} className="h-[68px] w-[120px] object-cover" />
                  ) : (
                    <span className="h-[68px] w-[120px] bg-navy-900/10" aria-hidden />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.label}</p>
                    <p className="text-xs text-navy-600">
                      {YACHTS[s.slug].name} · {new Date(s.createdAt).toLocaleDateString('en-GB')}
                    </p>
                    <Link className="mt-2 inline-block text-xs font-semibold tracking-[0.14em] text-champagne-700 uppercase" href={`/configurator/?${configurationToSearch(s.slug, s.config)}`}>
                      Open in configurator
                    </Link>
                  </div>
                  <button type="button" onClick={() => remove(s.id)} aria-label={`Delete ${s.label}`} className="p-2 text-navy-500 hover:text-navy-900">
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section aria-labelledby="requests" className={ROW}>
        <SectionHeading id="requests" title="Requests on this device" count={outbox.length} />
        <div className={BODY}>
          {outbox.length === 0 ? (
            <Empty text="Brochure, viewing and charter requests made from this device are listed here with their reference." href="/contact/" action="Make an inquiry" />
          ) : (
            <>
              <ul className="space-y-2 text-sm">
                {outbox.map((o) => (
                  <li key={o.reference} className="border border-navy-900/10 bg-white p-4">
                    <span className="font-semibold">{o.reference}</span> · {o.type} {o.yacht && `· ${o.yacht.toUpperCase()}`} · {new Date(o.createdAt).toLocaleString('en-GB')} ·{' '}
                    <span className={o.sent ? 'text-sea-600' : 'text-navy-500'}>{o.sent ? 'sent' : 'not sent (demonstration mode)'}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="mt-4 text-sm underline"
                onClick={() => {
                  clearOutbox();
                  notifyOutbox();
                }}
              >
                Delete stored requests
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

const ROW = 'grid gap-6 border-t border-navy-900/15 pt-10 lg:grid-cols-12 lg:gap-16';
const BODY = 'lg:col-span-8';

function SectionHeading({ id, title, count }: { id: string; title: string; count: number }) {
  return (
    <div className="lg:col-span-4">
      <h2 id={id} className="font-display text-3xl leading-tight text-navy-900 md:text-4xl">
        {title}
      </h2>
      <p className="mt-2 text-xs tracking-[0.16em] text-navy-500 uppercase">{count === 0 ? 'None yet' : `${count} saved`}</p>
    </div>
  );
}

function Empty({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-md leading-relaxed text-navy-700">{text}</p>
      <Link className={buttonClass('outline-dark', 'sm')} href={href}>
        {action}
      </Link>
    </div>
  );
}
