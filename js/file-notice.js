// Trình duyệt chặn module, ảnh và webcam khi mở trực tiếp bằng file://
if (location.protocol === 'file:') {
  addEventListener('DOMContentLoaded', () => {
    const n = document.createElement('div');
    n.textContent = 'Hãy chạy qua localhost (start.bat / start.sh) để dùng camera và hiện ảnh. Xem README.';
    n.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:999;padding:10px;text-align:center;background:#7a1530;color:#fff;font:14px sans-serif';
    document.body.appendChild(n);
  });
}
