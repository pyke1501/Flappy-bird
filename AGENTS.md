# Hướng dẫn làm việc với Flappy Bird

## Kiến trúc

- Game web dùng JavaScript và Canvas. `game.js` điều phối vòng lặp, giao diện và lưu trữ Classic. `flight.js` là mô phỏng dùng chung giữa client và Worker. `main.js` là điểm khởi chạy Electron.
- `online.js`, `profile.js` và `economy.js` xử lý phiên online, hồ sơ, đồng bộ và hiển thị tài sản. `server/worker.mjs` định tuyến API, dùng các module Foundation, Economy và Admin cùng binding D1 `DB`.
- `node scripts/build-online.mjs` ghi tài nguyên công khai, `_routes.json` và `_worker.js` vào `web-build`. Worker phục vụ tài nguyên Admin qua lớp xác thực. Build Windows dùng `dist`.

## Gameplay và giao diện

- Giữ nguyên physics Classic, hitbox, cách tính điểm và phiên bản replay trừ khi chủ dự án duyệt thay đổi. Giữ 30 skin trong `skins.js`, gồm 10 chim, 10 cột và 10 bầu trời. Bảo toàn điều kiện mở khóa theo điểm trong một lượt và mốc cao nhất 61.
- Duy trì một khung game phong cách pixel arcade. Hồ sơ, Kho Skin, Bảng xếp hạng và Nhiệm vụ mở từ nút nổi vào modal. Trong lúc bay chỉ hiện điểm và nút âm thanh. Giữ trạng thái xác minh, xu và XP trong Game Over, dưới nút chơi lại.
- Giữ sáu tab Hồ sơ, thao tác cảm ứng và Space, tránh truyền input từ modal sang game, trả focus khi đóng modal, và giữ chữ tối trên thẻ kem. Với tính năng mới, ưu tiên dùng menu hiện có.

## Dữ liệu và bảo mật

- Migration 0007 liên kết tài khoản với Player ID hiện hữu. Dùng D1 batch cho nâng cấp hồ sơ khách và xoay phiên. Luồng tài khoản người chơi và quản trị dùng phiên tách biệt. Giữ mật khẩu, mã đặt lại và token ngoài log hoặc báo cáo. [Kiến trúc tài khoản](AUTH-ARCHITECTURE.md)

- Máy chủ cấp session và seed, kiểm tra danh tính, thời hạn và replay trước khi tự tính điểm. Chỉ bắt đầu lượt online khi có session hợp lệ. Giữ lựa chọn chơi offline rõ ràng và lưu lượt offline tại thiết bị. Khi mất phản hồi, tra settlement và thử lại cùng session, gắn với đúng danh tính.
- Ghi điểm, settlement, ledger và biến động ví trong cùng giao dịch D1. Dùng khóa idempotency và ràng buộc claim. Xu và XP trong ví phải bằng tổng delta ledger. Giữ giao dịch gốc bất biến và điều chỉnh bằng giao dịch đối ứng có nguồn, quyền hạn và audit. Admin không được cấp xu hoặc XP tùy ý.
- Giữ tách biệt phiên người chơi và Admin. Bảo toàn kiểm tra hostname HTTPS, Origin, cookie an toàn, hạn và thu hồi phiên, giới hạn đăng nhập và fail-closed. Dự án dùng chế độ mật khẩu cho Admin, với Access là chế độ tùy chọn.
- Giữ mật khẩu, proof đăng nhập, verifier, recovery code, API token, file môi trường, database và bản sao lưu ngoài Git, build, log và báo cáo. Khi audit Cloudflare, chỉ kiểm tra tên Secret và dùng truy vấn SELECT tổng hợp.
- Giữ nguyên migration đã phát hành. 0006 là World of Cosmetics. Dùng migration bổ sung cho thay đổi schema có phê duyệt. Xác nhận DB đích và mốc phục hồi trước khi ghi.
- Giá Shop và quyền sở hữu do D1 quyết định. Debit, purchase và inventory commit cùng giao dịch. Giữ `balance = earned − revoked − spent` và đối chiếu với tổng delta ledger. Nếu thu hồi làm ví âm, chuyển sang rà soát và giữ lịch sử mua.

## Git, kiểm thử và triển khai

- Trước khi sửa, đọc tài liệu phiên bản liên quan, kiểm tra branch, commit, remote, thay đổi local và tệp chưa theo dõi. Bảo toàn công việc đang có. Mỗi lần phát hành phải truy được tới commit và tag được xác minh.
- Dùng Node 24 và lockfile hiện có. Chạy `npm.cmd test` và `npm.cmd run test:browser`. Với thay đổi Worker hoặc D1, chạy `node tests/pages-smoke.mjs` trên Wrangler Pages dev với database fixture và binding local riêng. Kiểm tra bố cục dọc và ngang, focus, điểm online, retry, offline, ví, quyền Admin và đối soát ledger theo phạm vi thay đổi.
- Project Pages là `flappy-bird`. Preview dùng nhánh Pages `leaderboard-preview` và D1 `flappy-bird-preview`. Production dùng nhánh Pages `main` và D1 `flappy-bird-production`. Xác minh project, nhánh, database ID, binding và Secret đúng môi trường. Dùng build mới từ commit xác định.
- Mọi deploy, migration, thay đổi Secret, rollback hoặc ghi dữ liệu Production cần chủ dự án phê duyệt. Trước khi thực thi, xác nhận backup hoặc bookmark, khả năng phục hồi và bản rollback tương thích. Sau phát hành, kiểm tra HTTPS, highscore, Economy, Admin và ledger.
- Ghi rõ kết quả kiểm thử của môi trường hiện tại, kiểm thử lịch sử và các mục chưa xác minh. Tiếp tục theo [roadmap đã duyệt](ROADMAP.md). Chốt thiết kế và cân bằng Economy trước khi viết Quest Update v1.4.
