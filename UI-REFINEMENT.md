# Flappy Bird v1.2.2

## Giao diện

v1.2.1 dành hai hàng phía trên máy game cho điều khiển, hồ sơ và tài sản. v1.2.2 dùng bốn nút nổi ở góc trái và nút âm thanh ở góc phải. Khi đang bay, máy game chỉ hiển thị nút âm thanh và điểm.

Hồ sơ giữ sáu tab và ô sửa biệt danh. Kho Skin và Nhiệm vụ dùng danh mục đã có. Kho Skin hiện bốn màu chim cổ điển cùng các nút trang bị sau khi mở khóa. Game Over giữ bảng điểm arcade, có nút Play Again thật và vùng kết quả có thể mở rộng. Trạng thái xác minh, lỗi mạng, thử lại và kết quả đã lưu nằm dưới nút chơi lại. Quà tri ân nằm trong khung game.

Game vẫn dùng canvas logic 288 × 512. Modal HTML mở từ khung game và giữ nội dung trong khung ở các bố cục dọc. Trên cửa sổ ngang thấp, modal dùng không gian khả dụng của viewport để giữ nút đóng và nội dung dễ thao tác. Nút nổi có kích thước 44 CSS px ở bảy viewport chính. Khoảng cách và kích thước co lại ở hai viewport ngang thấp.

## Phạm vi mã nguồn

Các file thay đổi cho v1.2.2 gồm `index.html`, `style.css`, `game.js`, `online.js`, `profile.js`, `tests/browser-online.mjs`, `CHANGELOG.md` và tài liệu này. Những thay đổi backend và Economy đã có trong bản sửa v1.2.1. SHA-256 của `flight.js`, `skins.js` và migration 0001–0005 trùng với bản trước khi chỉnh.

## Ảnh chụp Chrome

| Màn hình | Trước | Sau |
|---|---|---|
| Desktop | [v1.2.1](artifacts/ui-v122/before-desktop.png) | [v1.2.2](artifacts/ui-v122/after-desktop.png) |
| Mobile | [v1.2.1](artifacts/ui-v122/before-mobile.png) | [v1.2.2](artifacts/ui-v122/after-mobile.png) |

[Đang chơi](artifacts/ui-v122/playing.png) · [Game Over](artifacts/ui-v122/local-game-over.png) · [Hồ sơ](artifacts/ui-v122/profile.png) · [Kho Skin](artifacts/ui-v122/skins.png) · [Bảng xếp hạng](artifacts/ui-v122/local-board.png) · [Nhiệm vụ](artifacts/ui-v122/missions.png)

Ảnh trước lấy từ bản Preview v1.2.1. Ảnh sau lấy từ fixture Chrome cục bộ.

## Kiểm thử và triển khai

| Kiểm tra | Kết quả |
|---|---|
| `npm.cmd test` | PASS 29/29. Bao gồm replay, đồng bộ điểm, Economy, Foundation và Auth. |
| `npm.cmd run test:browser` | PASS. Đã đo vị trí và kích thước các nút, tỷ lệ canvas, tràn ngang/dọc trên 9 viewport. Đã thử modal, Escape, phục hồi focus, đổi màu, trang bị, đổi biệt danh, nút âm thanh, ẩn menu khi bay, phần thưởng Game Over và hai lượt chơi lại ngoại tuyến. |
| Tương phản và font | PASS qua bộ test hồ sơ 7 viewport. Chữ đo được ≥ 5,58:1 và cột biểu đồ ≥ 7,25:1. Đã kiểm tra font thực tế dựng chữ nhiệm vụ tiếng Việt. |
| Phản hồi đến muộn và mất mạng | PASS. Kết quả cũ không làm hiện phần thưởng cho lượt mới. Khi mất phản hồi sau commit, tra lại settlement và chỉ ghi một lần. |
| Smoke test HTML/CSS/API | PASS qua HTTPS. Alias phục vụ menu mới và bảng điểm trả HTTP 200. |
| Highscore và Economy trên Preview | PASS với hai hồ sơ Chrome độc lập, lần lượt 10 và 25 điểm. Sau khôi phục cùng danh tính, hai thiết bị đều thấy kỷ lục 25, 180 xu, 80 XP. Gửi lại session trả HTTP 409 và không cộng thưởng trùng. |

Build `web-build` triển khai trên `leaderboard-preview`, deployment `df25af9a-0c12-400b-846e-9cd14d788f3b`. [Mở Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/).

Các kiểm thử thiết bị dùng Chromium headless, viewport và cảm ứng giả lập. Firefox, Safari và thiết bị vật lý chưa được thử. Schema D1, Secrets và Production giữ nguyên.
