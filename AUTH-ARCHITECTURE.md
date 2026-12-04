# Xác thực người chơi v1.3.2

Username ASCII được chuẩn hóa chữ thường và có ràng buộc duy nhất. Biệt danh và tài sản nằm trên Player ID cũ. D1 batch xác minh phiên khách, đăng ký tài khoản, thu hồi phiên cũ và cấp phiên mới. Lỗi tên trùng hoặc lỗi ghi phiên hoàn tác cả batch.

Worker nhận mật khẩu qua HTTPS. Mỗi tài khoản có salt ngẫu nhiên 128 bit và lưu đầu ra cuối của ba bước PBKDF2-HMAC-SHA-512, mỗi bước 100.000 vòng với salt phân biệt theo bước. Phiên 30 ngày dùng cookie Secure, HttpOnly và SameSite=Strict. D1 lưu hash token. Origin, giới hạn theo IP và hash username, cùng thông báo lỗi chung áp dụng ở luồng đăng nhập. [Cloudflare Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) · [Giới hạn workerd](https://github.com/cloudflare/workerd/issues/1346) · [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

Đổi mật khẩu yêu cầu mật khẩu hiện tại. Đặt lại mật khẩu cần mã khôi phục hoặc mã hỗ trợ Admin dùng một lần. Thao tác thu hồi các phiên cũ và vô hiệu hóa mã dự phòng hiện tại. Người chơi có thể phát mã mới trong tab Bảo mật. Mã hỗ trợ Admin hết hạn sau 15 phút và chỉ chuyển sau khi xác minh quyền sở hữu.

| API | Mục đích |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | Tạo hoặc vào tài khoản |
| `GET /api/auth/me` | Đọc tài khoản và mã hồ sơ công khai |
| `POST /api/auth/change-password`, `POST /api/auth/recover` | Đổi hoặc đặt lại mật khẩu |
| `POST /api/auth/logout`, `POST /api/auth/logout-all` | Thu hồi phiên |
| `GET /api/sync/me`, `GET /api/sync/state` | Tải tiến trình skin |
| `GET /api/admin/accounts`, `POST /api/admin/accounts` | Tìm kiếm, kiểm tra audit, khóa, thu hồi và cấp mã đặt lại |
