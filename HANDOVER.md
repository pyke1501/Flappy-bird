# Tiếp quản Flappy Bird

v1.3.2 thêm tài khoản người chơi trên Player ID hiện tại. Migration 0007 và các đường dẫn đăng nhập, đồng bộ, hỗ trợ đặt lại được mô tả trong [Kiến trúc tài khoản](AUTH-ARCHITECTURE.md).

Production chạy v1.3.1 từ tag `v1.3.1` và commit `a11f38d`. D1 Production đã áp dụng 0006. Xem mã deployment, mốc rollback và hậu kiểm trong [Trạng thái phát hành](PROJECT-STATUS.md).

Dùng Node 24 và npm trên Windows. Khi chuyển máy, lấy nhánh đã xác nhận chứa source mới nhất và kiểm tra `git status` trước khi đồng bộ. Dùng `npm.cmd ci` để cài theo lockfile.

- `npm.cmd test` build Worker và chạy Node tests.
- `npm.cmd run test:browser` chạy Chrome với D1 fixture. `SHOP_SCREENSHOTS=1` ghi ảnh nghiệm thu tại `artifacts/world-of-cosmetics/`.
- `node scripts/build-online.mjs` tạo build Pages trong `web-build/`. `npm.cmd run build` đóng gói Windows.
- `npx.cmd wrangler@4 whoami` kiểm tra phiên Cloudflare. Nếu cần đăng nhập, chạy `npx.cmd wrangler@4 login` ngoài chat.

Preview dùng project `flappy-bird`, branch `leaderboard-preview` và D1 `flappy-bird-preview`. Production dùng `main` và `flappy-bird-production`. Xác nhận binding, migration hiện có và bookmark trước khi thực hiện thao tác ghi đã được duyệt. Production cần phê duyệt riêng. [Quy trình Shop](SHOP-ARCHITECTURE.md) · [Quản trị](ADMIN-GUIDE.md)
