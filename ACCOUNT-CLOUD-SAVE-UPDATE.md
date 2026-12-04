# Flappy Bird v1.3.2 · Simple Account & Cloud Save

Welcome có Đăng nhập, Đăng ký và Chơi khách trong khung game. Tab Bảo mật hiển thị tài khoản, thiết bị, mật khẩu và mã khôi phục. Đăng nhập đưa người chơi về Welcome với hồ sơ, kỷ lục, ví và trang bị đã lưu.

Migration `0007_accounts.sql` thêm tài khoản, thống kê đăng nhập sai, nhật ký và mã đặt lại. Hồ sơ khách giữ cùng Player ID khi nâng cấp. D1 trả tài sản và tiến trình hiện có cho thiết bị mới. Điểm đã xác minh cấp tiến trình skin cho tài khoản, đồng thời giữ tiến trình legacy đã lưu trước nâng cấp. Lịch sử cá nhân offline lưu theo thiết bị.

Hồ sơ và Shop làm mới khi mở, khi mạng trở lại và khi quay lại tab đã đăng nhập. Các thao tác nhận thưởng, mua và trang bị dùng các giao dịch và revision hiện có. Electron chạy tài nguyên đã đóng gói trong chế độ offline.

[Kiến trúc xác thực](AUTH-ARCHITECTURE.md) · [Trạng thái triển khai và kiểm thử](PROJECT-STATUS.md)
