/**
 * Personalised recommendations from visitor preferences. Transparent scoring:
 * each criterion contributes points and a human-readable reason.
 */
import type { UsageProfile, YachtDefinition } from '@/types/yacht';

export interface Preferences {
  guests: number;
  usage: UsageProfile;
  /** Budget ceiling in euros (fictional pricing); 0 = no limit. */
  budget: number;
  priority: 'speed' | 'space' | 'range' | 'wellness' | 'entertainment' | 'efficiency';
  crewed: 'owner-operated' | 'small-crew' | 'full-crew';
}

export interface Recommendation {
  yacht: YachtDefinition;
  score: number;
  reasons: string[];
  caveats: string[];
}

export function recommend(yachts: YachtDefinition[], prefs: Preferences): Recommendation[] {
  const maxSpeed = Math.max(...yachts.map((y) => y.specs.maxSpeedKn));
  const maxRange = Math.max(...yachts.map((y) => y.specs.rangeNm));
  const maxLength = Math.max(...yachts.map((y) => y.specs.lengthM));
  return yachts
    .map((yacht) => {
      const s = yacht.specs;
      const reasons: string[] = [];
      const caveats: string[] = [];
      let score = 0;

      const usage = yacht.suitability[prefs.usage];
      score += usage * 40;
      if (usage >= 0.8) reasons.push(`Designed for ${usageLabel(prefs.usage)}.`);
      else if (usage < 0.35) caveats.push(`Less suited to ${usageLabel(prefs.usage)}.`);

      if (s.guests >= prefs.guests) {
        score += 20;
        const spare = s.guests - prefs.guests;
        if (spare <= 4) reasons.push(`Accommodates ${s.guests} guests in ${s.cabins} cabins.`);
        else score -= Math.min(10, spare * 0.8);
      } else {
        score -= 25;
        caveats.push(`Hosts ${s.guests} guests — fewer than the ${prefs.guests} requested.`);
      }

      if (prefs.budget > 0) {
        if (s.indicativePriceEur <= prefs.budget) {
          score += 15;
          reasons.push('Within your indicative budget.');
        } else {
          const over = s.indicativePriceEur / prefs.budget;
          score -= Math.min(40, (over - 1) * 25);
          caveats.push('Above your indicative budget.');
        }
      }

      switch (prefs.priority) {
        case 'speed':
          score += (s.maxSpeedKn / maxSpeed) * 20;
          if (s.maxSpeedKn >= 30) reasons.push(`Top speed of ${s.maxSpeedKn} knots.`);
          break;
        case 'range':
          score += (s.rangeNm / maxRange) * 20;
          if (s.rangeNm >= 4000) reasons.push(`Ocean-crossing range of ${s.rangeNm.toLocaleString('en-GB')} nm.`);
          break;
        case 'space':
          score += (s.lengthM / maxLength) * 20;
          reasons.push(`${s.decks} decks over ${s.lengthM} metres.`);
          break;
        case 'wellness': {
          const w = yacht.amenities.interior.concat(yacht.amenities.outdoor).filter((a) => /spa|gym|wellness|pool|jacuzzi|hammam/i.test(a)).length;
          score += Math.min(20, w * 6);
          if (w) reasons.push('Wellness facilities aboard.');
          break;
        }
        case 'entertainment': {
          const e = yacht.amenities.entertainment.length + (yacht.amenities.entertainment.some((a) => /cinema/i.test(a)) ? 2 : 0);
          score += Math.min(20, e * 4);
          reasons.push(`${yacht.amenities.entertainment.slice(0, 2).join(' and ')}.`);
          break;
        }
        case 'efficiency':
          score += (1 - s.lengthM / maxLength) * 12 + (s.cruisingSpeedKn <= 15 ? 8 : 0);
          if (/hybrid|electric/i.test(s.propulsion)) reasons.push('Hybrid propulsion concept.');
          break;
      }

      const crewFit = prefs.crewed === 'owner-operated' ? s.crew <= 2 : prefs.crewed === 'small-crew' ? s.crew >= 2 && s.crew <= 9 : s.crew >= 9;
      if (crewFit) score += 10;
      else caveats.push(prefs.crewed === 'owner-operated' ? `Requires a crew of ${s.crew}.` : `Typical crew of ${s.crew}.`);

      return { yacht, score: Math.round(Math.max(0, Math.min(100, score))), reasons: reasons.slice(0, 4), caveats: caveats.slice(0, 2) };
    })
    .sort((a, b) => b.score - a.score);
}

export function usageLabel(u: UsageProfile): string {
  return {
    day: 'day cruising',
    weekend: 'weekends away',
    family: 'family holidays',
    entertaining: 'entertaining',
    expedition: 'expeditions',
    charter: 'charter',
    performance: 'performance',
  }[u];
}
