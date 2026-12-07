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
    <div className="space-y-16">
      <section aria-labelledby="fav">
        <h2 id="fav" className="font-display text-4xl text-navy-900">
          Favourite yachts
        </h2>
        {favorites.length === 0 ? (
          <p className="mt-4 text-navy-700">
            No favourites yet. Use the heart on any yacht in the <Link className="underline" href="/yachts/">collection</Link>.
          </p>
        ) : (
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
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
      </section>
      <section aria-labelledby="designs">
        <h2 id="designs" className="font-display text-4xl text-navy-900">
          Saved designs
        </h2>
        {saved.length === 0 ? (
          <p className="mt-4 text-navy-700">
            Designs you save in the <Link className="underline" href="/configurator/">configurator</Link> appear here.
          </p>
        ) : (
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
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
      </section>
      <section aria-labelledby="requests">
        <h2 id="requests" className="font-display text-4xl text-navy-900">
          Requests on this device
        </h2>
        {outbox.length === 0 ? (
          <p className="mt-4 text-navy-700">No inquiries stored.</p>
        ) : (
          <>
            <ul className="mt-6 space-y-2 text-sm">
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
      </section>
    </div>
  );
}
