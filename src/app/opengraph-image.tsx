import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';
export const alt = 'VELORA — Beyond the Horizon. An immersive 3D showroom for six fictional concept yachts.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: 'linear-gradient(180deg, #2c5b92 0%, #8aa4bd 42%, #f3d1a2 60%, #0b2337 62%, #050d16 100%)',
          color: '#fcfaf5',
          fontFamily: 'serif',
        }}
      >
        <div style={{ display: 'flex', fontSize: 22, letterSpacing: 8, textTransform: 'uppercase', color: '#efe2c2' }}>Fictional concept yachts · 18–85 m</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 150, letterSpacing: 24, lineHeight: 1 }}>VELORA</div>
          <div style={{ fontSize: 54, fontStyle: 'italic', marginTop: 12 }}>Beyond the Horizon</div>
          <div style={{ fontSize: 26, marginTop: 28, color: '#dcd1ba' }}>3D showroom · First-person walkthroughs · Real-time configurator</div>
        </div>
      </div>
    ),
    size,
  );
}
