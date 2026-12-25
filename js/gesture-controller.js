// Logic cử chỉ thuần tuý (không đụng DOM/Three.js) nên kiểm thử được bằng Node.
import { CONFIG } from './config.js';

const TIPS = [8, 12, 16, 20];

class OneEuro {
  constructor() { this.x = null; this.dx = 0; }
  filter(value, dt, c = CONFIG.filter) {
    if (this.x === null) { this.x = value; return value; }
    const alpha = cutoff => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
    this.dx += alpha(c.dCutoff) * ((value - this.x) / dt - this.dx);
    this.x += alpha(c.minCutoff + c.beta * Math.abs(this.dx)) * (value - this.x);
    return this.x;
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const palmSize = p => Math.max(dist(p[0], p[9]), dist(p[5], p[17]) * 1.25) || 1e-6;
const hysteresis = (was, value, on, off) => was ? value > off : value > on;

class Track {
  constructor(id) {
    this.id = id;
    this.filters = Array.from({ length: 42 }, () => new OneEuro());
    this.points = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    this.fingers = [false, false, false, false];
    this.thumb = false; this.pinch = false;
    this.lastSeen = 0; this.history = []; this.palm = null; this.prevPalm = null;
    this.pose = 'none';
  }

  update(raw, world, t, aspect) {
    const dt = Math.min(Math.max((t - this.lastSeen) / 1000, 1 / 120), 0.2);
    this.lastSeen = t;
    for (let i = 0; i < 21; i++) {
      this.points[i].x = this.filters[i * 2].filter(raw[i].x, dt);
      this.points[i].y = this.filters[i * 2 + 1].filter(raw[i].y, dt);
      this.points[i].z = raw[i].z || 0;
    }
    // Hình dạng bàn tay: ưu tiên toạ độ 3D (world), nếu không có thì bù tỷ lệ khung hình
    const shape = world || this.points.map(p => ({ x: p.x * aspect, y: p.y, z: p.z * aspect }));
    this.classify(shape);
    const p = this.points;
    this.prevPalm = this.palm;
    // x được lật gương để trùng với hướng người dùng nhìn thấy
    this.palm = { x: 1 - (p[0].x + p[5].x + p[9].x + p[17].x) / 4, y: (p[0].y + p[5].y + p[9].y + p[17].y) / 4 };
    this.speed = this.prevPalm ? Math.hypot(this.palm.x - this.prevPalm.x, this.palm.y - this.prevPalm.y) / dt : 0;
    this.history.push({ t, x: this.palm.x, y: this.palm.y });
    while (this.history.length && t - this.history[0].t > CONFIG.swipe.windowMs) this.history.shift();
  }

  classify(s) {
    const f = CONFIG.finger, palm = palmSize(s);
    TIPS.forEach((tip, i) => {
      const reach = dist(s[0], s[tip]) / (dist(s[0], s[tip - 2]) || 1e-6);
      const chain = dist(s[tip - 3], s[tip - 2]) + dist(s[tip - 2], s[tip - 1]) + dist(s[tip - 1], s[tip]);
      const straight = dist(s[tip - 3], s[tip]) / (chain || 1e-6);
      const was = this.fingers[i];
      this.fingers[i] = hysteresis(was, reach, f.reachOn, f.reachOff) && hysteresis(was, straight, f.straightOn, f.straightOff);
    });
    this.thumb = hysteresis(this.thumb, dist(s[4], s[17]) / palm, f.thumbOn, f.thumbOff);

    const c = CONFIG.pinch;
    const gap = dist(s[4], s[8]) / palm, indexReach = dist(s[0], s[8]) / palm;
    this.pinch = this.pinch ? gap < c.off && indexReach > c.indexReachOff : gap < c.on && indexReach > c.indexReachOn;

    const [i, m, r, p] = this.fingers;
    const curled = !i && !m && !r && !p;
    const img = this.points, rise = Math.hypot(img[0].x - img[9].x, img[0].y - img[9].y) * 0.5;
    if (this.pinch) this.pose = 'pinch';
    else if (curled && this.thumb && img[4].y < img[2].y - rise && img[4].y < img[5].y - rise * 0.5) this.pose = 'thumbUp';
    else if (curled) this.pose = 'fist';
    else if (i && m && r && p) this.pose = this.thumb ? 'open' : 'n4';   // 5 ngón / 4 ngón
    else if (i && m && r) this.pose = 'n3';
    else if (i && m && !p) this.pose = 'n2';
    else if (i && !m && !r && !p) this.pose = 'n1';
    else if (i && p && !m && !r) this.pose = 'rock';
    else this.pose = 'none';
  }
}

export class GestureController {
  constructor() { this.reset(); }

  reset() {
    this.tracks = []; this.nextId = 1;
    this.confirmed = 'none'; this.candidate = 'none'; this.since = 0; this.blockUntil = 0;
    this.heart = false; this.heartShape = false; this.heartSince = 0; this.heartLost = 0;
    this.lastSwipe = { t: -1e9, dir: 0 }; this.lastEffect = {};
    this.stillSince = 0; this.five = false; this.span = null;
    this.hadHands = false; this.lastHandTime = 0; this.window = [];
  }

  // Ghép bàn tay giữa các frame theo khoảng cách cổ tay
  match(hands, t, aspect) {
    this.tracks = this.tracks.filter(tr => t - tr.lastSeen <= CONFIG.lostGraceMs);
    const free = new Set(this.tracks);
    return hands.map(h => {
      let best = null, bestD = 0.3;
      free.forEach(tr => {
        const d = Math.hypot(tr.points[0].x - h.landmarks[0].x, tr.points[0].y - h.landmarks[0].y);
        if (d < bestD) { best = tr; bestD = d; }
      });
      if (best) free.delete(best);
      else { best = new Track(this.nextId++); this.tracks.push(best); }
      best.update(h.landmarks, h.world, t, aspect);
      return best;
    }).sort((a, b) => a.id - b.id);
  }

  isHeart(a, b, aspect) {
    const h = CONFIG.heart;
    const px = p => ({ x: p.x * aspect, y: p.y });
    const A = a.points.map(px), B = b.points.map(px);
    const palm = (palmSize(A) + palmSize(B)) / 2;
    const d = (i) => dist(A[i], B[i]) / palm;
    const on = this.heartShape;
    const drop = ((A[4].y + B[4].y) - (A[8].y + B[8].y)) / 2 / palm;
    return d(8) < (on ? h.indexOff : h.indexOn) &&
      d(4) < (on ? h.thumbOff : h.thumbOn) &&
      drop > (on ? h.drop * 0.5 : h.drop) &&
      d(0) > (on ? h.wristGap * 0.8 : h.wristGap) &&
      // ngón trỏ cong xuống hoặc ngang: đầu ngón không cao hơn khớp PIP quá nhiều
      A[8].y > A[6].y - palm * (on ? 0.5 : 0.3) && B[8].y > B[6].y - palm * (on ? 0.5 : 0.3);
  }

  update(hands, t, aspect = 4 / 3) {
    const events = [];
    const tracks = this.match(hands.slice(0, 2), t, aspect);

    if (!tracks.length) {
      this.window.length = 0; this.span = null;
      if (this.hadHands && t - this.lastHandTime > CONFIG.lostGraceMs) {
        this.reset();
        events.push({ type: 'handsLost' });
      }
      return this.result(events, tracks, 0);
    }
    this.hadHands = true; this.lastHandTime = t;

    const primary = tracks[0];
    let raw = primary.pose, suppress = false;

    // ---- Hai tay được ưu tiên hơn một tay ----
    if (tracks.length === 2) {
      const [a, b] = tracks;
      const shape = this.isHeart(a, b, aspect);
      this.heartShape = shape;
      const span = Math.hypot((a.palm.x - b.palm.x) * aspect, a.palm.y - b.palm.y);
      const size = (p) => Math.hypot((p[0].x - p[9].x) * aspect, p[0].y - p[9].y);
      const near = span < CONFIG.twoHand.nearDistance * (size(a.points) + size(b.points)) / 2;
      const same = a.pose === b.pose && (a.pose === 'open' || a.pose === 'fist');
      suppress = shape || (near && !same);
      if (a.pose === 'open' && b.pose === 'open' && !shape) {
        if (this.span) events.push({ type: 'zoom', factor: span / this.span });
        this.span = span;
      } else this.span = null;
    } else { this.heartShape = false; this.span = null; }

    if (this.heartShape) {
      this.heartSince ||= t; this.heartLost = 0;
      if (!this.heart && t - this.heartSince >= CONFIG.heart.confirmMs) {
        this.heart = true;
        this.confirmed = 'none'; this.candidate = 'none';
        events.push({ type: 'heartStart' });
      }
    } else {
      this.heartSince = 0;
      if (this.heart) {
        this.heartLost ||= t;
        if (t - this.heartLost >= CONFIG.heart.releaseMs) {
          this.heart = false;
          this.blockUntil = t + CONFIG.cooldownMs.afterHeart;
          events.push({ type: 'heartEnd' });
        }
      }
    }
    if (this.heart) suppress = true;
    if (suppress) raw = 'none';

    this.confirm(raw, t, events);
    this.motion(primary, t, events, tracks.length === 1 && !this.heart);

    this.window.push(raw === this.confirmed || this.heart ? 1 : 0);
    if (this.window.length > 30) this.window.shift();
    const stability = this.window.reduce((s, v) => s + v, 0) / this.window.length;
    return this.result(events, tracks, stability);
  }

  confirm(raw, t, events) {
    if (raw !== this.candidate) { this.candidate = raw; this.since = t; }
    if (raw === this.confirmed || t < this.blockUntil) return;
    const number = /^n\d$/;
    let ms = CONFIG.confirmMs[number.test(raw) ? 'number' : raw];
    if (this.confirmed === 'pinch') ms = Math.max(CONFIG.confirmMs.pinchRelease, ms);
    // Đang đổi từ số này sang số khác thì không thoát ảnh giữa chừng
    if (number.test(this.confirmed) && raw === 'none') ms = CONFIG.confirmMs.numberRelease;
    if (t - this.since < ms) return;

    const previous = this.confirmed;
    this.confirmed = raw;
    // Rời ảnh đang xem bằng số ngón (nắm / xòe tay tự đổi chế độ nên không cần)
    const viewing = number.test(previous) || this.five;
    this.five = false;
    if (viewing && !number.test(raw) && raw !== 'fist' && raw !== 'open') events.push({ type: 'photoEnd' });
    if (previous === 'pinch') {
      events.push({ type: 'pinchEnd' });
      // Đợi một chút để tư thế chuyển tiếp không bị hiểu thành nắm tay
      if (raw === 'fist') { this.confirmed = 'none'; this.since = t; this.blockUntil = t + CONFIG.cooldownMs.afterPinch; return; }
    }
    if (raw === 'pinch') events.push({ type: 'pinchStart' });
    else if (raw === 'fist' || raw === 'open') events.push({ type: 'pose', pose: raw });
    else if (number.test(raw)) events.push({ type: 'photo', number: Number(raw[1]) });
    else if (raw === 'rock' || raw === 'thumbUp') {
      if (t - (this.lastEffect[raw] ?? -1e9) >= CONFIG.cooldownMs.effect) {
        this.lastEffect[raw] = t;
        events.push({ type: raw });
      }
    }
  }

  motion(track, t, events, single) {
    const s = CONFIG.swipe;
    let swiped = false;
    const first = track.history[0];
    const swipeable = this.confirmed === 'open' || this.confirmed === 'pinch' || this.confirmed === 'none';
    if (single && swipeable && first && t > first.t) {
      const dx = track.palm.x - first.x, dy = track.palm.y - first.y;
      const speed = Math.abs(dx) / ((t - first.t) / 1000);
      const dir = Math.sign(dx);
      const wait = dir === this.lastSwipe.dir ? s.cooldownMs : s.reverseMs;
      if (Math.abs(dx) > s.distance && speed > s.speed && Math.abs(dx) > s.axisRatio * Math.abs(dy) && t - this.lastSwipe.t > wait) {
        this.lastSwipe = { t, dir };
        track.history.length = 0;
        events.push({ type: 'swipe', dir, speed });
        swiped = true;
      }
    }
    if (single && !swiped && track.prevPalm && t - this.lastSwipe.t > s.cooldownMs &&
        this.confirmed !== 'fist' && track.speed < CONFIG.move.maxSpeed) {
      const dx = track.palm.x - track.prevPalm.x, dy = track.palm.y - track.prevPalm.y;
      if (Math.hypot(dx, dy) > CONFIG.move.deadZone) events.push({ type: 'move', dx, dy });
    }

    // Xòe 5 ngón và giữ yên → ảnh số 5; cử động lại → quay về SCATTER
    const h = CONFIG.hold;
    if (this.confirmed === 'open' && single && track.speed < h.stillSpeed) {
      this.stillSince ||= t;
      if (!this.five && t - this.stillSince > h.afterMs) { this.five = true; events.push({ type: 'photo', number: 5 }); }
    } else if (this.confirmed !== 'open' || !single || track.speed > h.moveSpeed) {
      this.stillSince = 0;
      if (this.five) { this.five = false; events.push({ type: 'photoEnd' }); }
    }
  }

  result(events, tracks, stability) {
    return { events, tracks, stability, gesture: this.heart ? 'heart' : this.confirmed };
  }
}
