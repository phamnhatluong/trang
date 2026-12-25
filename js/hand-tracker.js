// Webcam + MediaPipe Hand Landmarker (Tasks Vision 0.10.3). Chỉ có MỘT vòng lặp nhận diện.
import { CONFIG } from './config.js';

const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
const COLORS = ['#00ff88', '#ffb020'];

export class HandTracker {
  constructor({ canvas, onResult, onStatus }) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.onResult = onResult; this.onStatus = onStatus;
    this.video = document.createElement('video');
    this.video.muted = true; this.video.playsInline = true;
    // Safari trên iPhone chỉ cập nhật hình khi video nằm trong trang
    this.video.setAttribute('playsinline', ''); this.video.setAttribute('muted', '');
    this.video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none;left:0;bottom:0';
    document.body.appendChild(this.video);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !this.stream) return;
      this.video.play().catch(() => {});
      this.keepAwake();
    });
    this.landmarker = null; this.stream = null; this.frame = 0; this.session = 0;
    this.delegate = 'GPU'; this.showSkeleton = true; this.showVideo = true;
    this.errors = 0; this.fps = 0; this.count = 0; this.fpsStart = 0;
    this.loop = this.loop.bind(this);
    window.addEventListener('pagehide', () => this.stop());
  }

  // Không để điện thoại tự tắt màn hình khi đang điều khiển bằng tay
  keepAwake() {
    navigator.wakeLock?.request('screen').then(lock => {
      if (this.stream) { this.wakeLock?.release(); this.wakeLock = lock; } else lock.release();
    }).catch(() => {});
  }

  async loadModel() {
    if (this.landmarker) return;
    this.loading ||= (async () => {
      this.onStatus({ ai: 'loading', message: '' });
      const { FilesetResolver, HandLandmarker } = await import(CONFIG.model.lib);
      const vision = await FilesetResolver.forVisionTasks(CONFIG.model.wasm);
      const m = CONFIG.model;
      const create = delegate => HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: m.task, delegate },
        runningMode: 'VIDEO', numHands: m.numHands,
        minHandDetectionConfidence: m.minDetection,
        minHandPresenceConfidence: m.minPresence,
        minTrackingConfidence: m.minTracking
      });
      try {
        this.landmarker = await create(this.delegate);
      } catch (error) {
        if (this.delegate === 'CPU') throw error;
        console.warn('GPU không dùng được, chuyển sang CPU:', error);
        this.delegate = 'CPU';
        this.landmarker = await create('CPU');
      }
      this.onStatus({ ai: 'ready', delegate: this.delegate });
    })().catch(error => {
      console.error(error);
      this.onStatus({ ai: 'error', message: 'Không tải được model AI. Kiểm tra mạng rồi bấm "Khởi động lại".' });
      throw error;
    }).finally(() => { this.loading = null; });
    return this.loading;
  }

  async start() {
    if (this.stream || this.starting) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onStatus({ camera: 'inactive', message: 'Không dùng được camera. Cần HTTPS/localhost; nếu đang mở trong Zalo, Messenger hay Facebook, hãy mở bằng Safari hoặc Chrome.' });
      return;
    }
    const session = ++this.session;
    this.starting = true;
    this.onStatus({ camera: 'starting', message: 'Đang xin quyền camera…' });
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: CONFIG.camera.width }, height: { ideal: CONFIG.camera.height }, facingMode: 'user' },
        audio: false
      });
      if (session !== this.session) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (this.stream !== stream) return;
        this.stop();
        this.onStatus({ message: 'Camera bị ngắt. Cắm lại rồi bấm "Bật camera".' });
      });
      this.video.srcObject = stream;
      await this.video.play();
      if (session !== this.session) return;
      this.onStatus({ camera: 'active', message: '' });
      this.lastVideoTime = -1; this.lastDetect = 0;
      this.frame = requestAnimationFrame(this.loop);
      this.keepAwake();
    } catch (error) {
      if (session !== this.session) return;
      this.stop();
      const text = {
        NotAllowedError: 'Bạn chưa cấp quyền webcam. Hãy cho phép camera trên thanh địa chỉ rồi bấm "Bật camera".',
        NotFoundError: 'Không tìm thấy camera. Vẫn điều khiển được bằng chuột, cảm ứng hoặc các nút.',
        NotReadableError: 'Camera đang bị ứng dụng khác sử dụng.'
      }[error.name] || 'Không mở được camera: ' + error.message;
      this.onStatus({ camera: 'inactive', message: text });
      return;
    } finally {
      if (session === this.session) this.starting = false;
    }
    try { await this.loadModel(); } catch { /* đã báo trên bảng trạng thái */ }
  }

  stop() {
    this.session++; this.starting = false;
    cancelAnimationFrame(this.frame); this.frame = 0;
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null; this.video.srcObject = null;
    this.wakeLock?.release(); this.wakeLock = null;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.onStatus({ camera: 'inactive' });
    this.onResult(null);
  }

  async restart() {
    this.stop();
    if (this.landmarker) { this.landmarker.close(); this.landmarker = null; }
    this.delegate = 'GPU'; this.errors = 0;
    await this.start();
  }

  loop(now) {
    if (!this.stream) return;
    this.frame = requestAnimationFrame(this.loop);
    const v = this.video;
    if (!this.landmarker || v.readyState < 2 || v.currentTime === this.lastVideoTime ||
        now - this.lastDetect < CONFIG.model.minIntervalMs) return;
    this.lastVideoTime = v.currentTime; this.lastDetect = now;

    let result;
    try {
      result = this.landmarker.detectForVideo(v, performance.now());
      this.errors = 0;
    } catch (error) {
      console.warn(error);
      if (++this.errors === 3) this.recover();
      return;
    }
    this.count++;
    if (now - this.fpsStart > 1000) {
      this.fps = Math.round(this.count * 1000 / (now - this.fpsStart));
      this.count = 0; this.fpsStart = now;
    }
    const hands = (result.landmarks || []).map((landmarks, i) => ({ landmarks, world: result.worldLandmarks?.[i] }));
    const out = this.onResult({ hands, time: now, aspect: v.videoWidth / v.videoHeight, fps: this.fps });
    this.draw(out?.tracks || []);
  }

  async recover() {
    this.landmarker?.close(); this.landmarker = null;
    if (this.delegate === 'CPU') {
      this.onStatus({ ai: 'error', message: 'AI gặp lỗi. Bấm "Khởi động lại".' });
      return;
    }
    this.delegate = 'CPU'; this.errors = 0;
    try { await this.loadModel(); } catch { /* đã báo */ }
  }

  draw(tracks) {
    const { ctx, canvas, video } = this;
    // Điện thoại cầm dọc cho khung hình dọc; xoay máy thì đổi theo
    const cw = Math.round(video.videoWidth / 2) || 320, ch = Math.round(video.videoHeight / 2) || 240;
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (this.showVideo) {
      ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(video, 0, 0, w, h); ctx.restore();
    }
    if (!this.showSkeleton) return;
    tracks.forEach((track, n) => {
      const lm = track.points, x = p => (1 - p.x) * w, y = p => p.y * h;
      ctx.strokeStyle = COLORS[n % 2]; ctx.lineWidth = 3;
      ctx.beginPath();
      for (const [a, b] of BONES) { ctx.moveTo(x(lm[a]), y(lm[a])); ctx.lineTo(x(lm[b]), y(lm[b])); }
      ctx.stroke();
      for (let i = 0; i < 21; i++) {
        const tip = i > 0 && i % 4 === 0;
        ctx.fillStyle = tip ? '#ff3b6b' : '#fff';
        ctx.beginPath(); ctx.arc(x(lm[i]), y(lm[i]), tip ? 5 : 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(track.palm.x * w, track.palm.y * h, 9, 0, Math.PI * 2); ctx.stroke();
    });
  }
}
