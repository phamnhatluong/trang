// Trái tim 3D + "I LOVE YOU", pháo chúc mừng, mưa sao. Chạy với cả three r128 và r160.
export function createEffects(THREE, scene, { height, centerY, lightIntensity = 0 }) {
  const texture = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const heartTexture = texture(64, 64, g => {
    g.fillStyle = '#fff'; g.shadowColor = '#ff4f9a'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(32, 52);
    g.bezierCurveTo(4, 32, 10, 10, 24, 12); g.bezierCurveTo(30, 13, 32, 19, 32, 22);
    g.bezierCurveTo(32, 19, 34, 13, 40, 12); g.bezierCurveTo(54, 10, 60, 32, 32, 52);
    g.fill();
  });
  const dot = texture(32, 32, g => {
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  });
  const unit = height / 34;
  const cloud = (count, size, map, color) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: size * unit, map, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    points.frustumCulled = false; points.visible = false;
    return points;
  };

  // --- Trái tim lớn ôm quanh cây ---
  const heart = new THREE.Group(); heart.position.y = centerY; scene.add(heart);
  const outline = cloud(700, 1.3, heartTexture, 0xff5fa8);
  const op = outline.geometry.attributes.position.array;
  for (let i = 0; i < 700; i++) {
    const a = i / 700 * Math.PI * 2, k = 0.93 + Math.random() * 0.1;
    op[i * 3] = 16 * Math.sin(a) ** 3 * k * unit;
    op[i * 3 + 1] = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k * unit;
    op[i * 3 + 2] = (Math.random() - 0.5) * 3 * unit;
  }
  heart.add(outline);

  const orbit = cloud(220, 1.8, heartTexture, 0xff8cc6);
  const seeds = Array.from({ length: 220 }, () => ({
    a: Math.random() * Math.PI * 2, r: (7 + Math.random() * 10) * unit,
    y: (Math.random() - 0.5) * height, s: 0.3 + Math.random() * 0.7
  }));
  scene.add(orbit);

  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture(1024, 256, g => {
      g.font = '700 130px "Great Vibes", "Quicksand", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffd6ea'; g.shadowColor = '#ff2d87'; g.shadowBlur = 36;
      g.fillText('I LOVE YOU', 512, 128);
    }), transparent: true, opacity: 0, depthWrite: false, depthTest: false
  }));
  label.position.set(0, centerY + height * 0.52, 0);
  scene.add(label);

  let light = null;
  if (lightIntensity) { light = new THREE.PointLight(0xff4f9a, 0, height * 3); light.position.set(0, centerY, height * 0.4); scene.add(light); }

  // --- Pháo chúc mừng ---
  const fire = cloud(500, 1.4, dot, 0xffd36b);
  const velocity = new Float32Array(1500);
  scene.add(fire);
  let fireLife = 0;

  // --- Mưa sao (cử chỉ hai ngón) ---
  const rain = cloud(350, 1.0, dot, 0xbfe4ff);
  const rp = rain.geometry.attributes.position.array;
  for (let i = 0; i < 350; i++) {
    rp[i * 3] = (Math.random() - 0.5) * height * 2;
    rp[i * 3 + 1] = centerY + (Math.random() - 0.5) * height * 1.6;
    rp[i * 3 + 2] = (Math.random() - 0.5) * height;
  }
  scene.add(rain);
  let rainOn = false, amount = 0, clock = 0;

  return {
    toggleRain() { rainOn = !rainOn; },
    celebrate() {
      const p = fire.geometry.attributes.position.array;
      for (let i = 0; i < 500; i++) {
        const j = i * 3, side = (i % 5 - 2) * height * 0.28;
        const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
        const v = height * (0.2 + Math.random() * 0.25);
        p[j] = side; p[j + 1] = centerY + height * (0.2 + (i % 2) * 0.2); p[j + 2] = 0;
        velocity[j] = Math.sin(b) * Math.cos(a) * v; velocity[j + 1] = Math.cos(b) * v; velocity[j + 2] = Math.sin(b) * Math.sin(a) * v;
      }
      fireLife = 1;
    },
    update(dt, showHeart) {
      clock += dt;
      amount += ((showHeart ? 1 : 0) - amount) * (1 - Math.exp(-4 * dt));
      const visible = amount > 0.01;
      outline.visible = orbit.visible = label.visible = visible;
      if (light) light.intensity = lightIntensity * amount;
      if (visible) {
        const beat = 1 + 0.07 * Math.max(0, Math.sin(clock * 5.5)) ** 3;
        heart.scale.setScalar(beat * (0.6 + 0.4 * amount));
        outline.material.opacity = label.material.opacity = amount;
        orbit.material.opacity = amount * 0.9;
        const p = orbit.geometry.attributes.position.array;
        for (let i = 0; i < seeds.length; i++) {
          const s = seeds[i], a = s.a + clock * s.s;
          p[i * 3] = Math.cos(a) * s.r; p[i * 3 + 2] = Math.sin(a) * s.r;
          p[i * 3 + 1] = centerY + s.y + Math.sin(clock * 2 + s.a) * unit;
        }
        orbit.geometry.attributes.position.needsUpdate = true;
        label.scale.set(height * 0.9 * beat, height * 0.225 * beat, 1);
      }
      fire.visible = fireLife > 0;
      if (fire.visible) {
        const p = fire.geometry.attributes.position.array;
        for (let i = 0; i < 1500; i += 3) {
          velocity[i + 1] -= height * 0.25 * dt;
          p[i] += velocity[i] * dt; p[i + 1] += velocity[i + 1] * dt; p[i + 2] += velocity[i + 2] * dt;
        }
        fire.geometry.attributes.position.needsUpdate = true;
        fireLife -= dt * 0.45; fire.material.opacity = Math.max(0, fireLife);
      }
      rain.visible = rainOn;
      if (rainOn) {
        for (let i = 1; i < rp.length; i += 3) {
          rp[i] -= height * 0.45 * dt;
          if (rp[i] < centerY - height * 0.8) rp[i] += height * 1.6;
        }
        rain.geometry.attributes.position.needsUpdate = true;
        rain.material.opacity = 0.9;
      }
    }
  };
}
