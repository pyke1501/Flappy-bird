# Bảng xếp hạng online

Flappy Bird dùng Cloudflare Pages, Functions Advanced Mode và binding D1 `DB`. Thư mục `web-build` chứa trang chơi và Worker. Bộ lọc gồm hôm nay, tuần này và mọi thời đại. Mỗi bảng có Top 100 và bục Top 3. Người chơi vẫn xem được hạng cá nhân khi nằm ngoài Top 100.

## Phát triển

Chạy từ thư mục dự án với Node 24. Các lệnh kiểm thử Node và Chrome dùng dữ liệu thử cục bộ.

```powershell
npm.cmd test
npm.cmd run test:browser
 
```

Để chạy smoke test với Wrangler Pages dev, dùng hướng dẫn [Foundation Update](FOUNDATION-UPDATE.md).

## API bảng xếp hạng

| Phương thức và đường dẫn | Chức năng |
|---|---|
| POST /api/players | Tạo hoặc nhận lại người chơi qua cookie, body chứa name |
| GET /api/players/me | Đọc biệt danh hiện tại |
| PATCH /api/players/me | Kiểm tra và cập nhật name |
| POST /api/game/start | Cấp session, seed, version, expires |
| POST /api/game/finish | Xác minh session, ticks, flaps rồi trả score, record và rank nếu đạt kỷ lục |
| GET /api/leaderboard | Top 100, đánh dấu hàng cá nhân và trả updatedAt |
| GET /api/leaderboard/me | Thứ hạng và điểm tốt nhất của người chơi trong kỳ |

Hai API xếp hạng nhận `period=daily`, `weekly` hoặc `all`. Thời gian lưu dưới dạng UTC milliseconds. Ngày đổi lúc 00:00 giờ Việt Nam. Tuần đổi lúc 00:00 thứ Hai. Xếp hạng theo điểm giảm dần, sau đó theo thời điểm server ghi nhận và ID nội bộ. Phản hồi công khai chứa tên, điểm, hạng và cờ đánh dấu người xem.

## Xác minh và dữ liệu

`flight.js` là mô phỏng dùng chung giữa game và Worker. Phiên online chạy bước 1/60 giây và dùng seed do server cấp. Client nạp trước một phiên. Khi chưa có phiên, game chơi và lưu kết quả trên máy.

Server kiểm tra quyền sở hữu, phiên bản, hạn 15 phút, thời gian tối thiểu đã trôi qua và chuỗi thao tác trước khi ghi. Replay tối đa 36.000 tick, 6.000 thao tác và 40.000 byte. Điểm được tính sau khi chim vượt hoàn toàn cặp cột. Ràng buộc duy nhất, batch D1 và trigger đóng phiên giữ kết quả mỗi lượt ở một bản ghi. Mô phỏng kiểm tra tính hợp lệ của replay. Do đó replay do bot tạo vẫn có thể vượt qua kiểm tra nếu tuân thủ vật lý. Khi mất mạng lúc gửi, kết quả nằm trong lịch sử local.

Migration 0002 đã tạo và backfill `period_bests`. Khóa người chơi có hiệu lực khi truy vấn bảng. Ẩn hoặc khôi phục điểm tính lại thành tích của người liên quan. Migration 0003 thêm phiên thiết bị, khôi phục, đồng bộ và nhật ký. Danh tính được giữ qua cookie Secure, HttpOnly, SameSite=Strict với hash phía server.

[Foundation Update](FOUNDATION-UPDATE.md) có chi tiết kiểm thử, Preview, Production và rollback. [Hướng dẫn quản trị](ADMIN-GUIDE.md) có cấu hình Cloudflare Access và lệnh CLI.
