/* The scanner ring: glossy white shell, printed dial, and a strip of light inside. */
import * as THREE from "three";

export const INNER = 1.21;
export const OUTER = 1.52;
const TALL = 0.31;

function profile(round = 0.09, steps = 7) {
  const corners = [
    [OUTER - round, TALL / 2 - round, 0],
    [INNER + round, TALL / 2 - round, 1],
    [INNER + round, -TALL / 2 + round, 2],
    [OUTER - round, -TALL / 2 + round, 3],
  ];
  const points = corners.flatMap(([x, y, quarter]) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = ((quarter + i / steps) * Math.PI) / 2;
      return new THREE.Vector2(x + Math.cos(a) * round, y + Math.sin(a) * round);
    }));
  return [...points, points[0].clone()];
}

function dial() {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 96;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  for (let i = 0; i < 180; i++) {
    const long = i % 15 === 0;
    c.fillRect((i / 180) * 4096, 96 - (long ? 44 : 24), long ? 6 : 3, long ? 44 : 24);
  }
  c.font = "40px 'Wide', sans-serif";
  c.textBaseline = "top";
  for (let i = 0; i < 12; i++) c.fillText(i % 3 === 1 ? "SCANFUZZ" : String(i * 30), (i / 12) * 4096 + 14, 8);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

/** Coloured studio panels, seen only as reflections in the shell. */
export function studio(renderer, [low, mid, hot]) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.03, 0.02, 0.06);
  const panel = (color, power, [x, y, z], [w, h]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel([1, 1, 1], 2.6, [0, 6, 1.5], [7, 3]);
  panel([1, 1, 1], 1.5, [-3, 2.5, 6], [2, 5]);
  panel(mid, 3.4, [-6, 0, -1], [3, 7]);
  panel(hot, 2.8, [6, 0.5, 1], [2.4, 6]);
  panel(low, 3, [0, -6, 0], [9, 5]);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.02);
  maker.dispose();
  room.children.forEach((mesh) => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  return texture;
}

export function createRing() {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.LatheGeometry(profile(), 180),
    new THREE.MeshPhysicalMaterial({ color: "#f1ecf7", roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }),
  );
  const print = new THREE.Mesh(
    new THREE.CylinderGeometry(OUTER + 0.003, OUTER + 0.003, 0.15, 180, 1, true),
    new THREE.MeshStandardMaterial({ color: "#150628", alphaMap: dial(), transparent: true, roughness: 0.5 }),
  );
  const slot = new THREE.Mesh(
    new THREE.CylinderGeometry(INNER - 0.002, INNER - 0.002, 0.15, 180, 1, true),
    new THREE.MeshStandardMaterial({ color: "#08030f", roughness: 0.25, side: THREE.DoubleSide }),
  );
  const light = new THREE.Mesh(
    new THREE.CylinderGeometry(INNER - 0.006, INNER - 0.006, 0.045, 180, 1, true),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  );
  const seams = [1, -1].map((side) => {
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry((INNER + OUTER) / 2 + 0.03, 0.009, 8, 180),
      new THREE.MeshStandardMaterial({ color: "#2a1440", roughness: 0.4 }),
    );
    seam.rotation.x = Math.PI / 2;
    seam.position.y = (side * TALL) / 2;
    return seam;
  });
  group.add(shell, print, slot, light, ...seams);
  return { group, light: light.material };
}
