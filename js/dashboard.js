// Bảng trạng thái, camera preview, hướng dẫn và các nút dự phòng.
export function createDashboard(actions) {
  const root = document.createElement('div');
  root.id = 'ht-root';
  root.innerHTML = `
  <section id="ht-panel" class="ht-box">
    <button class="ht-title" data-do="collapse">✋ HandTrack <span>▾</span></button>
    <dl>
      <dt>📷 Camera</dt><dd data-f="camera">⚪ Inactive</dd>
      <dt>🧠 AI</dt><dd data-f="ai">⚪ Chưa tải</dd>
      <dt>🖐 Phát hiện tay</dt><dd data-f="detected">⚪ Not Detected</dd>
      <dt>🔢 Số tay</dt><dd data-f="hands">0</dd>
      <dt>✨ Cử chỉ</dt><dd data-f="gesture">—</dd>
      <dt>🎄 Chế độ 3D</dt><dd data-f="mode">TREE</dd>
      <dt>⚡ FPS nhận diện</dt><dd data-f="fps">0</dd>
      <dt>📶 Ổn định</dt><dd><meter data-f="stability" min="0" max="1" low="0.4" high="0.75" optimum="1" value="0"></meter></dd>
    </dl>
    <p data-f="message" role="status"></p>
  </section>
  <section id="ht-camera" class="ht-box">
    <canvas width="320" height="240"></canvas>
    <div>
      <button data-do="camOn">Bật camera</button>
      <button data-do="camOff">Tắt</button>
      <button data-do="camRestart">Khởi động lại</button>
      <button data-do="preview">Ẩn hình</button>
      <button data-do="skeleton">Ẩn xương (K)</button>
    </div>
  </section>
  <section id="ht-guide" class="ht-box">
    <b>Cử chỉ</b> <small>(H để ẩn/hiện)</small>
    <ul>
      <li>✊ Nắm tay – TREE</li><li>🖐 Xòe tay – SCATTER</li><li>👌 Chụm ngón – FOCUS</li>
      <li>🤲 Hai tay ghép tim – HEART</li><li>↔ Di chuyển – xoay · Vẫy nhanh – đổi ảnh</li>
      <li>☝✌ Giơ 1–4 ngón – xem ảnh 1–4</li><li>🖐 Giữ yên 5 ngón – xem ảnh 5</li>
      <li>🤘 Trỏ + út – mưa sao · 👍 – chúc mừng</li>
      <li>👐 Hai tay xa/gần – zoom</li>
    </ul>
  </section>
  <nav id="ht-bar">
    <button data-mode="TREE" aria-label="Tree">✊<span> Tree</span></button><button data-mode="SCATTER" aria-label="Scatter">🖐<span> Scatter</span></button>
    <button data-mode="FOCUS" aria-label="Focus">👌<span> Focus</span></button><button data-mode="HEART" aria-label="Heart">🤲<span> Heart</span></button>
    <button data-do="prev" aria-label="Ảnh trước">◀</button><button data-do="next" aria-label="Ảnh sau">▶</button>
    <button data-do="guide" aria-label="Hướng dẫn">?</button>
  </nav>`;
  document.body.appendChild(root);

  const fields = Object.fromEntries([...root.querySelectorAll('[data-f]')].map(el => [el.dataset.f, el]));
  const canvas = root.querySelector('canvas');
  const panel = root.querySelector('#ht-panel');
  const guide = root.querySelector('#ht-guide');
  const camBox = root.querySelector('#ht-camera');
  if (matchMedia('(max-width: 760px), (max-height: 500px)').matches) {
    panel.classList.add('collapsed'); guide.hidden = true; camBox.classList.add('compact');
  }
  // Màn hình nhỏ: chạm vào khung camera để hiện/ẩn các nút
  canvas.addEventListener('click', () => camBox.classList.toggle('compact'));

  const local = {
    collapse: () => panel.classList.toggle('collapsed'),
    guide: () => { guide.hidden = !guide.hidden; }
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    b.blur();
    if (b.dataset.mode) actions.mode(b.dataset.mode);
    else (local[b.dataset.do] || actions[b.dataset.do])?.(b);
  });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'h') local.guide();
    if (key === 'k') actions.skeleton(root.querySelector('[data-do="skeleton"]'));
  });

  const set = (name, text) => { if (fields[name].textContent !== String(text)) fields[name].textContent = text; };
  return {
    canvas,
    set,
    stability: v => { fields.stability.value = v; },
    status(s) {
      if (s.camera) camBox.classList.toggle('off', s.camera === 'inactive');
      if (s.camera) set('camera', { active: '🟢 Active', starting: '🟡 Đang mở', inactive: '⚪ Inactive' }[s.camera]);
      if (s.ai) set('ai', { loading: '🟡 Loading', ready: `🟢 Ready (${s.delegate})`, error: '🔴 Error' }[s.ai]);
      if (s.message !== undefined) set('message', s.message);
    }
  };
}
