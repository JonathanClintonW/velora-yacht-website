'use client';
/**
 * Selective post-processing by quality tier. Low disables the composer
 * entirely (renderer tone mapping only); higher tiers add bloom for emissive
 * lighting, vignette, SMAA and optional depth of field for photography.
 */
import { useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, DepthOfField, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useCallback, useEffect } from 'react';
import * as THREE from 'three';
import { useQuality } from '@/hooks/useQuality';

export interface PostFXProps {
  /** World-space focus distance and range (metres). */
  depthOfField?: { distance: number; range: number; bokehScale: number } | null;
  bloomIntensity?: number;
  /** World-space ambient occlusion radius in metres (larger for exterior views seen from afar). */
  aoRadius?: number;
  /**
   * Ambient occlusion policy. 'ultra' (default) runs it only on Ultra: measured
   * on an integrated GPU, even half-resolution AO added 6–11 ms per frame aboard,
   * too much for High. 'tier' also enables it on High, for the photo studio,
   * where still-image quality matters more than frame rate.
   */
  ao?: 'tier' | 'ultra';
}

export default function PostFX({ depthOfField = null, bloomIntensity = 0.55, aoRadius = 2.5, ao = 'ultra' }: PostFXProps) {
  const quality = useQuality();
  const gl = useThree((s) => s.gl);
  const enabled = quality.postprocessing !== 'off' || Boolean(depthOfField);

  useEffect(() => {
    if (!enabled) return;
    const prev = gl.toneMapping;
    // The composer applies tone mapping in its final pass.
    gl.toneMapping = THREE.NoToneMapping;
    return () => {
      gl.toneMapping = prev === THREE.NoToneMapping ? THREE.AgXToneMapping : prev;
    };
  }, [gl, enabled]);

  const wantAO = quality.ambientOcclusion === 'fine' || (ao === 'tier' && quality.ambientOcclusion !== 'off');
  // N8AO auto-detects transparent materials (our glass) and then re-renders the
  // scene twice more per frame with full scene traversals. Glass needs no
  // occlusion of its own, so keep the single-pass path.
  const aoRef = useCallback((pass: { autoDetectTransparency: boolean; configuration: { transparencyAware: boolean } } | null) => {
    if (!pass) return;
    pass.autoDetectTransparency = false;
    pass.configuration.transparencyAware = false;
  }, []);

  if (!enabled && !depthOfField) return null;
  const full = quality.postprocessing === 'full';
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <>
        {wantAO ? (
          <N8AO
            ref={aoRef}
            aoRadius={aoRadius}
            distanceFalloff={1}
            intensity={3.2}
            aoSamples={quality.ambientOcclusion === 'fine' ? 12 : 6}
            denoiseSamples={quality.ambientOcclusion === 'fine' ? 6 : 3}
            denoiseRadius={8}
            halfRes
            depthAwareUpsampling
          />
        ) : null}
      </>
      <>{full ? <Bloom mipmapBlur intensity={bloomIntensity} luminanceThreshold={1.05} luminanceSmoothing={0.25} radius={0.65} /> : null}</>
      <>{depthOfField ? <DepthOfField worldFocusDistance={depthOfField.distance} worldFocusRange={depthOfField.range} bokehScale={depthOfField.bokehScale} /> : null}</>
      <Vignette offset={0.32} darkness={0.42} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      {/* AgX keeps highlights natural but flattens mid-tones: a light photographic grade restores them. */}
      <BrightnessContrast contrast={0.07} />
      <HueSaturation saturation={0.12} />
      <>{quality.antialias ? <SMAA /> : null}</>
    </EffectComposer>
  );
}
