// Đồ trang trí vàng 3D + bụi vàng + ngôi sao của bản Grand Luxury, phóng theo cây lớn.
// Dùng InstancedMesh: cả nghìn vật thể chỉ tốn vài lệnh vẽ.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const LUXURY = {
  ornaments: 900,   // tăng nếu muốn cây vàng dày hơn
  dust: 700,
  height: 24, radius: 8,   // kích thước gốc, được phóng 75/24 lần
  scale: 75 / 24, centerY: 15
};

function caneTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#880000'; g.beginPath();
  for (let i = -128; i < 256; i += 32) { g.moveTo(i, 0); g.lineTo(i + 32, 128); g.lineTo(i + 16, 128); g.lineTo(i - 16, 0); }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}

function makeItem(isDust) {
  const { height: h, radius } = LUXURY;
  const t = Math.random() ** 0.8;
  const r = Math.max(0.5, radius * (1 - t)) * (0.8 + Math.random() * 0.4);
  const angle = t * 50 * Math.PI + Math.random() * Math.PI;
  const far = isDust ? 12 + Math.random() * 20 : 8 + Math.random() * 12;
  const theta = Math.random() * Math.PI * 2, phi = Math.acos(2 * Math.random() - 1);
  const spin = isDust ? 2 : 1.4;
  const item = new THREE.Object3D();
  item.userData = {
    level: t,
    tree: new THREE.Vector3(Math.cos(angle) * r, t * h - h / 2, Math.sin(angle) * r),
    scatter: new THREE.Vector3(far * Math.sin(phi) * Math.cos(theta), far * Math.sin(phi) * Math.sin(theta), far * Math.cos(phi)),
    spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spin),
    size: isDust ? 0.5 + Math.random() : 0.4 + Math.random() * 0.5,
    scale: 0, phase: Math.random() * Math.PI * 2
  };
  item.position.copy(item.userData.tree);
  item.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  return item;
}

export function createLuxury(scene, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const gold = new THREE.MeshStandardMaterial({ color: 0xffd966, metalness: 1, roughness: 0.1, envMapIntensity: 1.3, emissive: 0x443300, emissiveIntensity: 0.3 });
  const green = new THREE.MeshStandardMaterial({ color: 0x0b4a22, metalness: 0.2, roughness: 0.8, emissive: 0x002200, emissiveIntensity: 0.2 });
  const red = new THREE.MeshPhysicalMaterial({ color: 0xb00000, metalness: 0.3, roughness: 0.2, clearcoat: 1, emissive: 0x330000 });
  const cane = new THREE.MeshStandardMaterial({ map: caneTexture(), roughness: 0.4 });
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xffeebb, transparent: true, opacity: 0.8 });

  const sphere = new THREE.SphereGeometry(0.5, 16, 12), box = new THREE.BoxGeometry(0.55, 0.55, 0.55);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0, 0.3, 0),
    new THREE.Vector3(0.1, 0.5, 0), new THREE.Vector3(0.3, 0.4, 0)]);

  const group = new THREE.Group();
  group.position.y = LUXURY.centerY;
  group.scale.setScalar(LUXURY.scale);
  scene.add(group);

  const sets = [
    [box, green, 0.40], [box, gold, 0.30], [sphere, gold, 0.22], [sphere, red, 0.05],
    [new THREE.TubeGeometry(curve, 16, 0.08, 8, false), cane, 0.03],
    [new THREE.TetrahedronGeometry(0.08, 0), dustMat, 0, true]
  ].map(([geometry, material, share, isDust]) => {
    const count = isDust ? LUXURY.dust : Math.round(LUXURY.ornaments * share);
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, isDust: !!isDust, items: Array.from({ length: count }, () => makeItem(isDust)) };
  });

  // Ngôi sao 3D trên đỉnh
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(3.75, 0),
    new THREE.MeshStandardMaterial({ color: 0xffdd88, emissive: 0xffaa00, emissiveIntensity: 1, metalness: 1, roughness: 0 }));
  star.position.set(0, LUXURY.centerY + 39.5, 0);
  scene.add(star);

  // Đèn (chỉ tác động lên vật liệu kim loại; phần còn lại của cảnh không đổi)
  const k = LUXURY.scale, k2 = k * k, y = LUXURY.centerY;
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const inner = new THREE.PointLight(0xffaa00, 2 * k2, 20 * k);
  inner.position.set(0, y + 5 * k, 0); scene.add(inner);
  [[0xffcc66, 1200, 30, 40, 40], [0x6688ff, 600, -30, 20, -30]].forEach(([color, power, x, h, z]) => {
    const spot = new THREE.SpotLight(color, power * k2, 0, 0.5, 0.5);
    spot.position.set(x * k, h * k + y, z * k);
    spot.target.position.set(0, y, 0);
    scene.add(spot, spot.target);
  });
  const fill = new THREE.DirectionalLight(0xffeebb, 0.8);
  fill.position.set(0, 0, 50); scene.add(fill);

  return {
    update(dt, time, mode, rotation, reveal) {
      group.rotation.set(rotation.x, rotation.y, 0);
      const isTree = mode === 'TREE';
      const move = Math.min(1, 2 * dt), grow = Math.min(1, 4 * dt);
      for (const set of sets) {
        set.items.forEach((item, i) => {
          const d = item.userData;
          item.position.lerp(isTree ? d.tree : d.scatter, move);
          if (mode === 'SCATTER') {
            item.rotation.x += d.spin.x * dt; item.rotation.y += d.spin.y * dt; item.rotation.z += d.spin.z * dt;
          } else if (isTree) item.rotation.y += 0.5 * dt;
          let s = d.size;
          if (set.isDust) s = isTree ? 0 : d.size * (0.8 + 0.4 * Math.sin(time * 4 + d.phase)) * (mode === 'FOCUS' ? 0.5 : 1);
          else if (mode === 'FOCUS') s = d.size * 0.6;
          else if (isTree && d.level > reveal) s = 0;
          d.scale += (s - d.scale) * grow;
          item.scale.setScalar(d.scale);
          item.updateMatrix();
          set.mesh.setMatrixAt(i, item.matrix);
        });
        set.mesh.instanceMatrix.needsUpdate = true;
      }
      star.visible = isTree && reveal > 0.9;
      star.rotation.y += dt * 0.8;
    }
  };
}
