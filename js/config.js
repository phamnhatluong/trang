// Mọi ngưỡng nhận diện nằm ở đây. "On" = ngưỡng bật, "Off" = ngưỡng tắt (hysteresis).
// Khoảng cách được chia cho kích thước lòng bàn tay nên không phụ thuộc tay gần/xa camera.
// Điện thoại / máy tính bảng: giảm tải để mượt và đỡ nóng máy
export const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const CONFIG = {
  camera: MOBILE ? { width: 480, height: 360 } : { width: 640, height: 480 },
  model: {
    lib: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/+esm',
    wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm',
    task: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    numHands: 2,
    minDetection: 0.6, minPresence: 0.6, minTracking: 0.5,
    minIntervalMs: MOBILE ? 60 : 33   // ~16 lần/giây trên điện thoại, ~30 trên máy tính
  },
  filter: { minCutoff: 1.4, beta: 8, dCutoff: 1 },   // One Euro Filter
  finger: {
    reachOn: 1.18, reachOff: 1.05,        // (cổ tay→đầu ngón) / (cổ tay→khớp PIP)
    straightOn: 0.86, straightOff: 0.74,  // độ thẳng của ngón (1 = thẳng tuyệt đối)
    thumbOn: 1.18, thumbOff: 1.0          // (đầu ngón cái→gốc ngón út) / lòng tay
  },
  pinch: { on: 0.28, off: 0.45, indexReachOn: 1.2, indexReachOff: 1.05 },
  confirmMs: { fist: 220, open: 180, pinch: 120, number: 450, numberRelease: 450, rock: 500, thumbUp: 600, none: 150, pinchRelease: 140 },
  cooldownMs: { afterPinch: 350, afterHeart: 600, effect: 2500 },
  heart: {
    indexOn: 0.75, indexOff: 1.15,   // khoảng cách 2 đầu ngón trỏ / lòng tay
    thumbOn: 0.85, thumbOff: 1.25,   // khoảng cách 2 đầu ngón cái / lòng tay
    drop: 0.45,                      // đầu ngón cái phải thấp hơn đầu ngón trỏ
    wristGap: 1.0,                   // 2 cổ tay phải tách xa nhau
    confirmMs: 350, releaseMs: 450
  },
  swipe: { windowMs: 260, distance: 0.16, speed: 1.1, axisRatio: 1.7, cooldownMs: 450, reverseMs: 800 },
  move: { maxSpeed: 1.0, deadZone: 0.0015 },   // nhanh hơn maxSpeed được coi là vẫy
  hold: { stillSpeed: 0.07, moveSpeed: 0.25, afterMs: 1100 },   // giữ yên 5 ngón → ảnh 5
  twoHand: { nearDistance: 3.2 },
  lostGraceMs: 350,
  control: {
    rotateGainY: 5.0, rotateGainX: 2.5, maxTiltX: 0.55, smoothing: 7,
    galleryImpulse: 0.9, galleryFriction: 2.2, galleryMaxVelocity: 3.0,
    minZoom: 0.6, maxZoom: 1.8
  }
};
