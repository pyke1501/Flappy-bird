# Flappy Bird v1.2.1

## Chẩn đoán

Bản v1.2 tải trước session bằng `Online.prepare()`. Nếu người chơi chạm hoặc nhấn Space khi request còn chờ, `Online.take()` trả null và game đã chuyển sang PLAYING. Lượt đó không có seed, không ghi replay và không gọi `POST /api/game/finish`. Cùng nhánh này cũng xảy ra khi ticket hết hạn lúc màn hình chờ còn mở. Khi mất phản hồi sau finish, bản v1.2 chỉ cho kiểm tra lại từ Game Over hiện tại. Người chơi có thể rời màn hình đó dù kết quả đã commit hoặc đang chờ gửi.

Đã tái hiện trên alias HTTPS của deployment v1.2. Chrome có mạng, request `POST /api/game/start` bị giữ lại, Game Over hiện “Ngoại tuyến” và danh sách request ghi nhận 0 lần `POST /api/game/finish`. Trước thử nghiệm, thống kê D1 Preview có 143 session verified, 45 open và 0 rejected. Session open cũng có thể do tải trước hoặc bỏ lượt. Số liệu tổng hợp chưa quy được lỗi về một session lịch sử cụ thể.

Alias trả HTML và script với revalidation. Source không đăng ký service worker. Bindings Preview và Production được cấu hình tới hai D1 khác nhau. Kiểm tra D1 từ alias đã được thực hiện ở Preview.

## Thay đổi

- `online.js` và `game.js` chờ ticket trước khi chuyển trạng thái chơi online. Thời gian dùng được lấy từ `lifetimeMs` của server, trừ độ trễ bằng đồng hồ monotonic. Vé phải còn đủ thời gian cho thời lượng tối đa của replay và phần đệm gửi. Người chơi vẫn có thể chọn chơi ngoại tuyến khi kết nối thất bại.
- `online.js` giữ các lượt online chưa xác nhận trong bộ nhớ của tab, tối đa tám lượt. Khi mạng trở lại hoặc sau lỗi thử lại được, client ưu tiên tra settlement theo session trước khi gửi lại replay. Retry dùng cùng cookie, Player ID và session. Lượt bắt đầu ngoại tuyến không có replay để tải lên. Chơi tiếp sẽ thay nội dung Game Over nhưng lượt trước vẫn có thể cập nhật ví và bảng điểm sau commit.
- `economy.js` và `index.html` hiển thị trạng thái mở phiên, xác minh, đã lưu, chưa xác minh, mất kết nối, thử lại và chơi ngoại tuyến. Khi chuyển hồ sơ, các lượt chờ của hồ sơ cũ bị hủy trên client.
- `server/worker.mjs` trả thêm TTL từ server. Retry một replay đã bị từ chối tiếp tục trả 422. Session đã commit tiếp tục trả 409 khi POST lần nữa. Client tra kết quả qua GET settlement đã xác thực.

Không có migration mới. SHA-256 của `flight.js` và migration 0001–0005 giữ nguyên. Quy tắc xếp hạng, xác minh replay và trigger cấp thưởng giữ nguyên.

## Kiểm thử

`npm.cmd test` đạt 29/29, gồm 28 bài hiện có. Bài mới so kết quả mô phỏng fixed-step ở 30/60/120/144 Hz, frame chậm và khoảng ngắt thời gian 5 giây. Đây là fixture mô phỏng, chưa đo trên phần cứng 120/144 Hz thật.

`npm.cmd run test:browser` PASS. Chrome giả lập mobile và chạy desktop, bao gồm trì hoãn mở phiên và lệch đồng hồ một ngày, mất mạng trong lượt online, bắt đầu lượt ngoại tuyến, timeout sau commit, tự tra kết quả, chơi lượt mới khi response cũ đến và kiểm tra chỉ có một settlement/thưởng cấp. Bộ hồi quy Foundation, Admin và Economy cũng chạy lại.

## Kết quả trên Preview HTTPS

Đã build bằng `node scripts/build-online.mjs` và triển khai deployment `8ec7a3fd-5ee6-4156-82fa-6d22917b5eb9` trên `leaderboard-preview`. [Mở Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/).

| Kịch bản | Kết quả |
|---|---|
| Hai Player ID độc lập | PASS. Fixture Chrome phát lại lượt 10 và 25 điểm qua API thực. Người đạt 10 điểm thấy người đạt 25 điểm trên bảng sau Làm mới. Thưởng lần lượt 60 xu/25 XP và 150 xu/55 XP. |
| Hai trình duyệt sau khôi phục cùng Player ID | PASS. Hai lượt 10 và 25 điểm cho personal best 25, 180 xu, 80 XP, cấp 1 trên cả hai trình duyệt. Đã kiểm tra GET personal rank ngày, tuần và mọi thời đại. |
| Retry và đối soát | PASS. Ba request lặp trả 409. D1 có 2 điểm verified trên hồ sơ dùng chung và 1 điểm trên hồ sơ độc lập còn lại. Đối soát ví, XP, ledger, settlement và giao dịch đối ứng trả 0 dòng bất nhất, đọc 556 hàng và ghi 0 hàng. |

Mẫu đã lược thông tin nhận dạng. `POST /api/game/start` trả 201 với session, seed, expires, lifetimeMs và version. `POST /api/game/finish` với replay của lượt 25 điểm trả 200, `verified: true` và `score: 25`. Gửi lại cùng session trả 409. `GET /api/leaderboard/me?period=all` trên hai thiết bị đã khôi phục trả `score: 25`. Worker tail của deployment cuối xác nhận các lần gọi start/finish đã được xử lý. Mã HTTP và dữ liệu phần thưởng được kiểm tra trong browser.

Cấu hình Cloudflare của Production, Admin Secrets và schema giữ nguyên. Các bài thử refresh rate thực hiện bằng mô phỏng, và kiểm thử HTTPS dùng hai hồ sơ Chromium. Firefox, Safari, điện thoại hay màn hình 120/144 Hz vật lý và tải kéo dài chưa được xác minh trong đợt này.
