/**
 * Self-contained downloadable documents (configuration summaries and yacht
 * specification sheets). Generated client-side; nothing is uploaded.
 */
import { getOption, MATERIAL_SLOTS, SLOT_MAP, type YachtConfiguration } from '@/engine/materials/palette';
import type { YachtDefinition } from '@/types/yacht';
import { formatEuro, formatNumber } from './format';

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const STYLE = `
  body{font-family:Georgia,'Times New Roman',serif;color:#0c1c2b;background:#fcfaf5;margin:0;padding:48px;max-width:980px}
  h1{font-weight:400;font-size:40px;margin:0 0 4px} h2{font-weight:400;font-size:24px;margin:36px 0 12px;border-bottom:1px solid #c2a063;padding-bottom:6px}
  .eyebrow{font:600 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#7f663a}
  table{width:100%;border-collapse:collapse;font:14px/1.5 Helvetica,Arial,sans-serif} td,th{padding:8px 6px;border-bottom:1px solid #ece4d3;text-align:left;vertical-align:top}
  th{font-weight:600;color:#36597a;width:38%} .sw{display:inline-block;width:18px;height:18px;border:1px solid #0002;vertical-align:middle;margin-right:8px}
  p{font:14px/1.7 Helvetica,Arial,sans-serif} .note{color:#5a7a98;font-size:12px}
  @media print{body{padding:0}}
`;

function shell(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>${STYLE}</style></head><body>${body}</body></html>`;
}

export function configurationSummaryHtml(yacht: YachtDefinition, config: YachtConfiguration, shareUrl: string): string {
  const rows = (group: 'exterior' | 'interior') =>
    MATERIAL_SLOTS.filter((s) => SLOT_MAP[s].group === group)
      .map((slot) => {
        const o = getOption(slot, config.materials[slot]);
        return `<tr><th>${escape(SLOT_MAP[slot].label)}</th><td><span class="sw" style="background:${o.swatch}"></span>${escape(o.label)}</td></tr>`;
      })
      .join('');
  return shell(
    `${yacht.name} configuration`,
    `<p class="eyebrow">VELORA · Configuration summary</p>
     <h1>${escape(yacht.name)}${config.name ? ` · “${escape(config.name)}”` : ''}</h1>
     <p>${escape(yacht.category)} · ${formatNumber(yacht.specs.lengthM, 1)} m · generated ${new Date().toLocaleString('en-GB')}</p>
     <h2>Exterior</h2><table>${rows('exterior')}<tr><th>Transom lettering</th><td>${escape(config.name || '—')}</td></tr></table>
     <h2>Interior</h2><table>${rows('interior')}</table>
     <h2>Share</h2><p><a href="${escape(shareUrl)}">${escape(shareUrl)}</a></p>
     <p class="note">VELORA is a fictional brand. This summary describes a visual concept only and is not a quotation or a contractual specification.</p>`,
  );
}

export function specificationSheetHtml(yacht: YachtDefinition, url: string): string {
  const s = yacht.specs;
  const rows: [string, string][] = [
    ['Length overall', `${formatNumber(s.lengthM, 1)} m`],
    ['Beam', `${formatNumber(s.beamM, 1)} m`],
    ['Draft', `${formatNumber(s.draftM, 1)} m`],
    ['Air draft', `${formatNumber(s.airDraftM, 1)} m`],
    ['Displacement', `${formatNumber(s.displacementT)} t`],
    ['Guests / cabins', `${s.guests} guests in ${s.cabins} cabins`],
    ['Crew', String(s.crew)],
    ['Decks', String(s.decks)],
    ['Cruising / maximum speed', `${s.cruisingSpeedKn} / ${s.maxSpeedKn} kn`],
    ['Range', `${formatNumber(s.rangeNm)} nm`],
    ['Fuel / fresh water', `${formatNumber(s.fuelL)} L / ${formatNumber(s.freshWaterL)} L`],
    ['Propulsion', s.propulsion],
    ['Hull / superstructure', `${s.hullMaterial} / ${s.superstructureMaterial}`],
    ['Indicative price (fictional)', formatEuro(s.indicativePriceEur)],
    ['Indicative weekly charter (fictional)', formatEuro(s.charterWeekEur)],
  ];
  return shell(
    `${yacht.name} specification`,
    `<p class="eyebrow">VELORA · ${escape(yacht.category)} · Specification summary</p>
     <h1>${escape(yacht.name)}</h1><p><em>${escape(yacht.tagline)}</em></p>
     ${yacht.description.map((p) => `<p>${escape(p)}</p>`).join('')}
     <h2>Concept specifications</h2><table>${rows.map(([k, v]) => `<tr><th>${escape(k)}</th><td>${escape(v)}</td></tr>`).join('')}</table>
     <h2>Amenities</h2><table>
       <tr><th>Interior</th><td>${yacht.amenities.interior.map(escape).join(', ')}</td></tr>
       <tr><th>Outdoor</th><td>${yacht.amenities.outdoor.map(escape).join(', ')}</td></tr>
       <tr><th>Entertainment</th><td>${yacht.amenities.entertainment.map(escape).join(', ')}</td></tr></table>
     <p class="note">All values are fictional concept data for demonstration and are not verified engineering or commercial information. ${escape(url)}</p>`,
  );
}

export function downloadText(content: string, filename: string, type = 'text/html'): void {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Shares via the Web Share API when available, otherwise copies to the clipboard. */
export async function shareLink(title: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
