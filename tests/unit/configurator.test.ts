import { beforeEach, describe, expect, it } from 'vitest';
import { DESIGN_COLLECTIONS, getCollection } from '@/engine/materials/collections';
import { MATERIAL_SLOTS, SLOT_MAP, sanitizeYachtName } from '@/engine/materials/palette';
import { defaultConfiguration, useConfigurator } from '@/stores/configurator';
import { configurationFromSearch, configurationToSearch, decodeMaterials, encodeMaterials } from '@/utils/configCodec';

describe('configuration codec (shareable URLs)', () => {
  it('round-trips every curated collection', () => {
    for (const c of DESIGN_COLLECTIONS) expect(decodeMaterials(encodeMaterials(c.materials), getCollection('classic-maritime').materials)).toEqual(c.materials);
  });

  it('round-trips through URL search parameters, including the transom name', () => {
    const config = { materials: getCollection('midnight-luxury').materials, name: 'SERENITY' };
    const search = new URLSearchParams(configurationToSearch('x85', config));
    expect(search.get('yacht')).toBe('x85');
    expect(configurationFromSearch(search, defaultConfiguration('x85'))).toEqual(config);
  });

  it('falls back to defaults for tampered or unknown codes', () => {
    const fallback = getCollection('classic-maritime').materials;
    expect(decodeMaterials('v9.zzzz', fallback)).toEqual(fallback);
    expect(decodeMaterials(null, fallback)).toEqual(fallback);
    const partial = decodeMaterials('v1.zz', fallback);
    expect(partial.hullColor).toBe(fallback.hullColor);
    for (const slot of MATERIAL_SLOTS) expect(SLOT_MAP[slot].options.some((o) => o.id === partial[slot])).toBe(true);
  });

  it('sanitises yacht names', () => {
    // Leading spaces and unsafe characters are removed; a trailing space is kept while typing.
    expect(sanitizeYachtName('  serenity <script>  ')).toBe('SERENITY SCRIPT ');
    expect(sanitizeYachtName('m/y aurora!')).toBe('MY AURORA');
    expect(sanitizeYachtName('a'.repeat(40))).toHaveLength(18);
  });
});

describe('configurator store', () => {
  beforeEach(() => {
    useConfigurator.setState({ saved: [], drafts: {} });
    useConfigurator.getState().load('g60');
  });

  it('supports undo and redo of material changes', () => {
    const s = useConfigurator.getState();
    const original = s.current.materials.hullColor;
    s.setMaterial('hullColor', 'bordeaux');
    s.setMaterial('deck', 'pale-cork');
    expect(useConfigurator.getState().current.materials.deck).toBe('pale-cork');
    useConfigurator.getState().undo();
    expect(useConfigurator.getState().current.materials.deck).not.toBe('pale-cork');
    useConfigurator.getState().undo();
    expect(useConfigurator.getState().current.materials.hullColor).toBe(original);
    useConfigurator.getState().redo();
    expect(useConfigurator.getState().current.materials.hullColor).toBe('bordeaux');
  });

  it('applies collections and resets to the model default', () => {
    useConfigurator.getState().applyCollection('modern-scandinavian');
    expect(useConfigurator.getState().current.materials).toEqual(getCollection('modern-scandinavian').materials);
    useConfigurator.getState().reset();
    expect(useConfigurator.getState().current).toEqual(defaultConfiguration('g60'));
  });

  it('saves configurations locally and keeps per-yacht drafts', () => {
    useConfigurator.getState().setName('Aurora');
    const entry = useConfigurator.getState().save('Evening design');
    expect(useConfigurator.getState().saved[0]).toEqual(entry);
    expect(entry.config.name).toBe('AURORA');
    useConfigurator.getState().load('s18');
    useConfigurator.getState().load('g60');
    expect(useConfigurator.getState().current.name).toBe('AURORA');
    const raw = JSON.parse(localStorage.getItem('velora:configurator') ?? '{}') as { state?: { saved?: unknown[] } };
    expect(raw.state?.saved?.length).toBe(1);
  });
});
