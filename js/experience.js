// Nối engine nhận diện với cảnh 3D. Trang chỉ cần đọc mode / rotation / gallery mỗi frame.
import { CONFIG } from './config.js';
import { GestureController } from './gesture-controller.js';
import { ModeMachine } from './mode-machine.js';
import { HandTracker } from './hand-tracker.js';
import { createDashboard } from './dashboard.js';
import { createEffects } from './effects.js';

const NAMES = { none: '—', fist: '✊ Nắm tay', open: '🖐 Xòe tay (5)', pinch: '👌 Chụm ngón',
  n1: '☝ 1 ngón', n2: '✌ 2 ngón', n3: '3 ngón', n4: '4 ngón', rock: '🤘 Mưa sao', thumbUp: '👍 Ngón cái', heart: '🤲 Trái tim' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createExperience({ treeSpin }) {
  const c = CONFIG.control;
  const machine = new ModeMachine();
  const controller = new GestureController();
  const rotation = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let host = null, effects = null, handPresent = false;

  const xp = {
    rotation, galleryAngle: 0, galleryVelocity: 0, selectedIndex: 0, zoom: 1,
    get mode() { return machine.mode; },
    // HEART giữ nguyên cây thông, trái tim bay xung quanh
    get sceneMode() { return machine.mode === 'HEART' ? 'TREE' : machine.mode; }
  };

  function transition(change) {
    const before = machine.mode;
    change();
    const after = machine.mode;
    if (before === after) return;
    if (after === 'FOCUS') {
      xp.galleryVelocity = 0;
      const front = host?.frontPhotoIndex();
      if (front >= 0) xp.selectedIndex = front;
    }
    // Đưa góc xoay về trong một vòng để cây không quay tít khi đổi chế độ
    rotation.y = Math.atan2(Math.sin(rotation.y), Math.cos(rotation.y));
    target.y = rotation.y; target.x = rotation.x;
  }

  function changePhoto(dir, speed = 1.5) {
    const count = host?.photoCount() || 0;
    if (!count) return;
    if (machine.mode === 'FOCUS') xp.selectedIndex = (xp.selectedIndex + dir + count) % count;
    else if (machine.mode === 'SCATTER') {
      xp.galleryVelocity = clamp(xp.galleryVelocity + dir * Math.min(speed, 4) * c.galleryImpulse,
        -c.galleryMaxVelocity, c.galleryMaxVelocity);
    }
  }

  function handle(event) {
    if (event.type === 'move') {
      if (machine.mode === 'SCATTER') {
        target.y += event.dx * c.rotateGainY;
        target.x = clamp(target.x + event.dy * c.rotateGainX, -c.maxTiltX, c.maxTiltX);
      }
    } else if (event.type === 'swipe') changePhoto(event.dir, event.speed);
    else if (event.type === 'zoom') xp.zoom = clamp(xp.zoom * event.factor, c.minZoom, c.maxZoom);
    else if (event.type === 'photo') {
      // Số ngón = tên file (1 ngón → 1.png). Thiếu file thì bỏ qua.
      const index = host ? host.photoIndex(event.number) : -1;
      if (index < 0) return;
      transition(() => machine.apply(event));
      if (machine.mode === 'FOCUS') xp.selectedIndex = index;
    }
    else if (event.type === 'thumbUp') effects?.celebrate();
    else if (event.type === 'rock') effects?.toggleRain();
    else transition(() => machine.apply(event));
  }

  const ui = createDashboard({
    mode: mode => transition(() => machine.set(mode)),
    prev: () => changePhoto(-1),
    next: () => changePhoto(1),
    camOn: () => tracker.start(),
    camOff: () => tracker.stop(),
    camRestart: () => tracker.restart(),
    preview: button => {
      tracker.showVideo = !tracker.showVideo;
      button.textContent = tracker.showVideo ? 'Ẩn hình' : 'Hiện hình';
    },
    skeleton: button => {
      tracker.showSkeleton = !tracker.showSkeleton;
      button.textContent = tracker.showSkeleton ? 'Ẩn xương (K)' : 'Hiện xương (K)';
    }
  });

  const tracker = new HandTracker({
    canvas: ui.canvas,
    onStatus: s => ui.status(s),
    onResult: data => {
      if (!data) {   // camera tắt
        controller.reset(); handPresent = false;
        handle({ type: 'handsLost' });
        ui.set('hands', 0); ui.set('detected', '⚪ Not Detected'); ui.set('gesture', '—'); ui.set('fps', 0); ui.stability(0);
        return null;
      }
      const out = controller.update(data.hands, data.time, data.aspect);
      out.events.forEach(handle);
      handPresent = out.tracks.length > 0;
      ui.set('hands', out.tracks.length);
      ui.set('detected', handPresent ? '🟢 Detected' : '⚪ Not Detected');
      ui.set('gesture', NAMES[out.gesture]);
      ui.set('fps', data.fps);
      ui.stability(out.stability);
      return out;
    }
  });

  function bindPointer(element) {
    const points = new Map();
    let pinch = 0;
    let start = null;
    element.addEventListener('pointerdown', e => {
      points.set(e.pointerId, e); element.setPointerCapture(e.pointerId);
      start = points.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    });
    const end = e => { points.delete(e.pointerId); pinch = 0; };
    element.addEventListener('pointerup', e => {
      // Vuốt nhanh ngang: đổi ảnh đang xem / xoay gallery
      if (start && points.size === 1) {
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (e.timeStamp - start.t < 400 && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) changePhoto(Math.sign(dx));
      }
      start = null;
      end(e);
    });
    element.addEventListener('pointercancel', end);
    element.addEventListener('pointermove', e => {
      const last = points.get(e.pointerId);
      if (!last) return;
      points.set(e.pointerId, e);
      if (points.size === 2) {
        const [a, b] = [...points.values()];
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch) handle({ type: 'zoom', factor: d / pinch });
        pinch = d;
        return;
      }
      target.y += (e.clientX - last.clientX) / innerWidth * 5;
      target.x = clamp(target.x + (e.clientY - last.clientY) / innerHeight * 2, -c.maxTiltX, c.maxTiltX);
    });
    element.addEventListener('wheel', e => {
      e.preventDefault();
      handle({ type: 'zoom', factor: Math.exp(-e.deltaY * 0.001) });
    }, { passive: false });
  }

  // Trang gọi một lần khi cảnh 3D đã sẵn sàng
  xp.attach = sceneHost => {
    if (host) return;
    host = sceneHost;
    effects = createEffects(host.THREE, host.scene, host.effects);
    bindPointer(host.element);
  };
  xp.startCamera = () => tracker.start();

  // Trang gọi mỗi frame render
  xp.update = dt => {
    const mode = machine.mode;
    if (mode === 'TREE' || mode === 'HEART') { target.y += treeSpin * dt; target.x = 0; }
    else if (!handPresent) target.y += 0.1 * dt;
    const k = 1 - Math.exp(-c.smoothing * dt);
    rotation.x += (target.x - rotation.x) * k;
    rotation.y += (target.y - rotation.y) * k;

    xp.galleryAngle += xp.galleryVelocity * dt;
    xp.galleryVelocity *= Math.exp(-c.galleryFriction * dt);
    if (Math.abs(xp.galleryVelocity) < 0.01) xp.galleryVelocity = 0;

    effects?.update(dt, mode === 'HEART');
    ui.set('mode', mode);
  };
  return xp;
}
