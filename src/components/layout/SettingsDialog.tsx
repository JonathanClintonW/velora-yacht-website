'use client';
import Dialog from '@/components/ui/Dialog';
import { Segmented, Slider, Toggle } from '@/components/ui/Controls';
import { QUALITY } from '@/engine/optimization/quality';
import { useSettings } from '@/stores/settings';

export default function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings();
  return (
    <Dialog open={open} onClose={onClose} title="Experience settings" description="Saved on this device only.">
      <div className="space-y-7">
        <Segmented
          label="Experience"
          value={s.experience ?? 'full'}
          onChange={s.setExperience}
          options={[
            { value: 'full', label: 'Full 3D experience' },
            { value: 'lite', label: 'Lightweight experience' },
          ]}
        />
        <p className="-mt-4 text-xs leading-relaxed text-ivory-300">
          The lightweight experience never starts the 3D engine: you still get specifications, image previews, interactive deck plans, comparisons and inquiry forms.
        </p>
        <Segmented
          label="Graphics quality"
          value={s.quality}
          onChange={s.setQuality}
          options={[
            { value: 'auto', label: `Automatic (${QUALITY[s.activeTier].label})` },
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High' },
            { value: 'ultra', label: 'Ultra' },
          ]}
        />
        <Segmented
          label="Motion"
          value={s.motion}
          onChange={s.setMotion}
          options={[
            { value: 'system', label: 'Follow system' },
            { value: 'reduce', label: 'Reduce motion' },
            { value: 'full', label: 'Full motion' },
          ]}
        />
        <div className="space-y-5 border-t border-ivory-100/10 pt-6">
          <Toggle label="Sound effects" description="Muted by default. Synthesised locally, no downloads." checked={s.audio} onChange={s.setAudio} />
          <Toggle label="Stable deck in walkthrough" description="Removes wave motion while exploring interiors to reduce motion sickness." checked={s.stableDeck} onChange={s.setStableDeck} />
          <Toggle label="Tour captions" checked={s.captions} onChange={s.setCaptions} />
          <Toggle label="Invert vertical look" checked={s.invertY} onChange={s.setInvertY} />
          <Toggle label="Show performance statistics" checked={s.showStats} onChange={s.setShowStats} />
          <Slider label="Look sensitivity" min={0.3} max={2.5} step={0.05} value={s.lookSensitivity} onChange={s.setLookSensitivity} format={(v) => `${v.toFixed(2)}×`} />
        </div>
      </div>
    </Dialog>
  );
}
