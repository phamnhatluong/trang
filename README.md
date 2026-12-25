# Merrytree3D – Advanced Hand Tracking

## Đưa lên GitHub Pages
1. Tạo repo mới trên GitHub (tài khoản miễn phí cần để **Public**), ví dụ `merrytree3d`.
2. Giải nén, rồi ở repo chọn **Add file → Upload files** và kéo toàn bộ file, thư mục bên trong vào (`index.html` phải nằm ngay gốc repo). Bấm **Commit changes**.
3. Vào **Settings → Pages**. Ở **Source** chọn **Deploy from a branch**, nhánh **main**, thư mục **/(root)**, rồi **Save**.
4. Đợi vài phút, mở `https://<tên-tài-khoản>.github.io/merrytree3d/` và cho phép camera.

Hoặc dùng git, chạy trong thư mục đã giải nén:

    git init -b main
    git add .
    git commit -m "Merrytree3D"
    git remote add origin https://github.com/<tên-tài-khoản>/merrytree3d.git
    git push -u origin main

Lưu ý:
- Repo public và trang Pages ai cũng xem được, **kể cả ảnh**. Hãy thay ảnh riêng tư trước khi tải lên.
- Tên file phân biệt hoa thường: `1.PNG` khác `1.png`, `Audio.mp3` khác `audio.mp3`.
- Sau khi sửa mà trang chưa đổi, đợi vài phút rồi tải lại bằng `Ctrl+F5`.

## Chạy trên máy
Cần Python 3, Chrome hoặc Edge, webcam và **mạng Internet** (Three.js, MediaPipe và model AI tải từ CDN).

- Windows: bấm đúp `start.bat`
- macOS/Linux: `./start.sh`
- VS Code: dùng Live Server

Mở http://localhost:8000. Không mở trực tiếp file HTML (file://) vì trình duyệt chặn module và camera.

## Trang
Chỉ có một trang `index.html` với một cây thông duy nhất: cực quang, thiên hà, sao băng, tuyết, đèn, châu, kẹo, quà
(bản Aurora) và đồ trang trí vàng 3D, bụi vàng, ngôi sao, khung ảnh, phát quang (bản Grand Luxury).

Chỉnh độ dày đồ trang trí vàng ở đầu `js/luxury-ornaments.js` (`ornaments`, `dust`).

## Trên điện thoại
- Mở link GitHub Pages bằng **Safari** (iPhone) hoặc **Chrome** (Android), không mở trong Zalo/Messenger/Facebook.
- Bấm **Start**, cho phép camera. Dựng điện thoại cách bạn khoảng nửa mét để thấy trọn bàn tay (cử chỉ hai tay cần cả hai tay trong khung).
- Chạm vào khung camera để hiện/ẩn các nút camera.
- Kéo để xoay, chụm 2 ngón để zoom, vuốt nhanh ngang để đổi ảnh.
- Máy được giảm số hạt và tần suất nhận diện để đỡ nóng.

## Cử chỉ
| Cử chỉ | Tác dụng |
|---|---|
| ✊ Nắm tay | Thu về cây thông |
| 🖐 Xòe tay | Bung hạt, quà, ảnh |
| 👌 Chụm ngón cái + trỏ | Phóng lớn ảnh đang ở gần nhất; thả ra để quay lại |
| 🤲 Hai tay ghép tim (ngón cái chạm nhau ở dưới, ngón trỏ chạm nhau ở trên) | HEART + I LOVE YOU |
| ↔ Di chuyển tay chậm | Xoay không gian (chế độ SCATTER) |
| Vẫy nhanh trái/phải | Xoay gallery; khi đang chụm thì chuyển ảnh |
| ☝ Giơ 1–4 ngón (ngón cái gập) | Xem `1.png`–`4.png`; 1 = trỏ, 2 = trỏ+giữa, 3 = trỏ+giữa+áp út, 4 = bốn ngón |
| 🖐 Xòe 5 ngón, giữ yên 1 giây | Xem `5.png`; cử động tay để quay lại |
| 🤘 Ngón trỏ + út | Bật/tắt mưa sao |
| 👍 Ngón cái | Pháo chúc mừng |
| 👐 Hai tay xòe, đưa xa/gần | Zoom |

Phím `H`: ẩn/hiện hướng dẫn. Phím `K`: ẩn/hiện khung xương.
Không có camera: dùng thanh nút phía dưới, kéo chuột/ngón tay để xoay, lăn chuột hoặc chụm 2 ngón để zoom.

## Chỉnh độ nhạy
Tất cả ngưỡng nằm trong `js/config.js`.
- Khó nhận chụm ngón: tăng `pinch.on`
- Khó ghép tim: tăng `heart.indexOn`, `heart.thumbOn`
- Đổi trạng thái chậm: giảm `confirmMs`
- Vẫy khó ăn: giảm `swipe.speed`, `swipe.distance`

## Ảnh và âm thanh
- Ảnh: `1.png`–`5.png` cạnh file HTML (số trong tên = số ngón); nếu thiếu cả năm thì dùng `img/a1–a4.jpg` (hiện là ảnh giữ chỗ ghi số 1–4).
  Trang hiện 5 ảnh `.png` thay cho ảnh trong `img/`.
- Nhạc: trang phát `audio.mp3` nếu bạn đặt file vào đây (file này chưa được cung cấp).

## Cấu trúc
    js/config.js              ngưỡng
    js/gesture-controller.js  phân loại cử chỉ (kiểm thử được bằng Node)
    js/mode-machine.js        TREE / SCATTER / FOCUS / HEART
    js/hand-tracker.js        camera + MediaPipe + vẽ khung xương
    js/experience.js          nối engine với cảnh 3D
    js/dashboard.js           bảng điều khiển
    js/effects.js             trái tim, pháo, mưa sao
    js/scene.js               cảnh 3D
    js/luxury-ornaments.js    đồ trang trí vàng, ngôi sao, đèn

## Kiểm thử
`node tests/gesture.test.js` (dùng bàn tay giả lập).
Chưa kiểm thử với webcam thật, model AI thật và hình ảnh WebGL thật.

## Đã sửa so với bản gốc
- Không còn kẹt màn hình loading khi không cấp quyền camera.
- Chụm ngón không còn chọn ảnh ngẫu nhiên.
