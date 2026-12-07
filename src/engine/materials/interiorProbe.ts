/**
 * A light probe shaped like a yacht saloon rather than a photo studio: warm
 * lacquered walls, a wood floor, a pale ceiling with downlights and long bands
 * of daylight glazing on both sides. Interior surfaces use it for image-based
 * lighting, so mirrors, lacquer and polished floors reflect a believable room
 * (three's RoomEnvironment is a dark grey box that reads as black in mirrors).
 * Unlit materials carry HDR radiance directly; no lights are needed.
 */
import * as THREE from 'three';

export function createInteriorProbeScene(): THREE.Scene {
  const scene = new THREE.Scene();
  // The probe is captured from the origin: lift the room so that is eye height.
  const room = new THREE.Group();
  room.position.y = -1.5;
  scene.add(room);
  const L = 12;
  const W = 8;
  const H = 3;
  const add = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, scale = 1) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(scale), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    room.add(mesh);
    return mesh;
  };
  // Walls, floor and ceiling (radiance as lit by daylight and downlights).
  const walls = add(new THREE.BoxGeometry(L, H, W), '#d6cec2', 1.05);
  (walls.material as THREE.MeshBasicMaterial).side = THREE.BackSide;
  walls.position.y = H / 2;
  // A sunlit floor: the main source of bounce light for ceilings.
  const floor = add(new THREE.PlaneGeometry(L - 0.01, W - 0.01), '#c4a888', 1.15);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.005;
  // Daylight glazing bands along both long sides and the forward end.
  for (const s of [-1, 1]) {
    const band = add(new THREE.PlaneGeometry(L * 0.8, 1.5), '#dbe7f2', 2.6);
    band.position.set(0, 1.6, s * (W / 2 - 0.02));
    band.rotation.y = s > 0 ? Math.PI : 0;
    const sea = add(new THREE.PlaneGeometry(L * 0.8, 0.4), '#4f6a80', 1.2);
    sea.position.set(0, 0.65, s * (W / 2 - 0.02));
    sea.rotation.y = band.rotation.y;
  }
  const bow = add(new THREE.PlaneGeometry(W * 0.7, 1.4), '#dbe7f2', 2.2);
  bow.position.set(L / 2 - 0.02, 1.6, 0);
  bow.rotation.y = -Math.PI / 2;
  // Downlights and a warm cove line.
  for (let x = -L / 2 + 1.5; x < L / 2; x += 2.25) {
    for (const z of [-W / 4, W / 4]) {
      const spot = add(new THREE.CircleGeometry(0.09, 16), '#fff3e0', 22);
      spot.rotation.x = Math.PI / 2;
      spot.position.set(x, H - 0.01, z);
    }
  }
  for (const s of [-1, 1]) {
    const cove = add(new THREE.PlaneGeometry(L * 0.9, 0.05), '#ffcf96', 6);
    cove.position.set(0, H - 0.08, s * (W / 2 - 0.05));
    cove.rotation.y = s > 0 ? Math.PI : 0;
  }
  return scene;
}

/** Disposes the probe scene's geometry and materials once it has been baked. */
export function disposeProbeScene(scene: THREE.Scene): void {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material | undefined)?.dispose();
  });
}
