/** Live sailing state shared between the HUD and the 3D scene (mutable, read every frame). */
export const sailState = { speedKn: 0, targetKn: 0, heading: 0, targetHeading: 0, distanceNm: 0 };
export type SailCamera = 'bridge' | 'captain' | 'passenger' | 'chase';
