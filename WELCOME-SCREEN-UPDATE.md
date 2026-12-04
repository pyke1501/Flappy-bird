# Flappy Bird v1.2.4 — Poster Welcome Screen Update

## Thiết kế

Màn hình chào được dựng riêng cho game. Canvas dùng lại sprite chim vàng, cột Classic, mây, mặt đất và lớp đồi của dự án. Bầu trời tím chuyển sang màu hoàng hôn, mây và địa hình dịch chuyển ở tốc độ khác nhau. Chim lơ lửng và vỗ cánh bằng các khung hình sprite hiện có. Tiêu đề pixel và icon của các nút Welcome dùng SVG cục bộ. Chế độ giảm chuyển động giữ cảnh tĩnh và bỏ fade.

`assets/images/welcome-title.svg` là wordmark tạo cho bản cập nhật này. Canvas tiếp tục dựng toàn bộ cảnh khi ảnh tiêu đề tải chậm. Nếu ảnh lỗi, chữ FLAPPY BIRD thay thế wordmark. Build Pages và Electron cùng đóng gói tệp SVG.

## Luồng chơi và modal

Trang và ứng dụng mở ở `WELCOME`. Nút **Chơi ngay**, Enter trên nút đang focus hoặc Space khi focus ở ngoài các điều khiển chuyển sang `READY`. Luồng chuẩn bị phiên online mở tại mốc này. Cần thao tác tiếp theo để flap và vào `PLAYING`. PLAY AGAIN tiếp tục quay về READY. Nút âm thanh tái sử dụng trạng thái mute và Audio Manager v1.2.3.

**Hồ sơ** và **Xếp hạng** mở đúng modal đang dùng trong game. Đóng hoặc nhấn Escape trả focus về nút đã mở. Danh tính, đồng bộ và dữ liệu bảng xếp hạng có thể tải trong Welcome. Phiên gameplay chỉ được chuẩn bị sau khi người chơi chọn Chơi ngay.

## Kiểm thử

`npm.cmd test` chạy 33 bài Node. `WELCOME_SCREENSHOTS=1` với `npm.cmd run test:browser` ghi ảnh vào `artifacts/welcome-v124/`. Bộ Chrome kiểm tra chín kích thước, bàn phím và cảm ứng giả lập, focus, giảm chuyển động, sự cố tải ảnh, hồi quy âm thanh, Highscore, Economy và offline. `TEST_WELCOME_PREVIEW=1` kiểm tra frontend trên HTTPS Preview với API fixture cục bộ.

Ảnh nghiệm thu gồm [desktop](artifacts/welcome-v124/welcome-1366x768.png), [mobile](artifacts/welcome-v124/welcome-390x844.png), [landscape](artifacts/welcome-v124/welcome-568x320.png), [Hồ sơ](artifacts/welcome-v124/welcome-profile.png), [Xếp hạng](artifacts/welcome-v124/welcome-leaderboard.png), [READY](artifacts/welcome-v124/ready.png), [đang chơi](artifacts/welcome-v124/playing.png) và [Game Over](artifacts/welcome-v124/game-over.png). Các ảnh có dữ liệu hồ sơ và điểm dùng fixture.

Bản Windows v1.2.4 trong `artifacts/electron-v1.2.4/win-unpacked/` đã mở đúng Welcome, tải SVG từ `app.asar`, mở hai modal và chuyển sang READY. Chưa thử Safari, Firefox hoặc thiết bị di động vật lý trong đợt này.

## Triển khai

Preview chạy deployment `b35dc809-4240-4441-8dab-a9254cd824fa`, nhánh `leaderboard-preview`, build từ cây làm việc trên commit nền v1.2.3 `1a422f2`. Alias và URL cố định đều trả SVG với `image/svg+xml` và SHA-256 khớp build. Chrome đã kiểm tra Welcome và âm thanh trên HTTPS. Luồng Highscore và Economy trên Preview dùng fixture cục bộ. Production trước và sau đợt triển khai được xác nhận ở `13f8f901-fae5-48e7-9ef7-96e60e7f6156`. [Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/) · [Deployment v1.2.4](https://b35dc809.flappy-bird-bfw.pages.dev/)
