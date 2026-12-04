# Nhật ký thay đổi

## v1.3.2 — Simple Account & Cloud Save

- Thêm đăng ký, đăng nhập và chơi khách từ Welcome. Nâng cấp giữ Player ID và tài sản của hồ sơ khách.
- Tải hồ sơ, kỷ lục online, ví, skin thành tích, kho đồ và trang bị từ D1. Thêm đổi mật khẩu, mã khôi phục và đăng xuất tất cả thiết bị.
- Thêm tài khoản người chơi vào Admin Dashboard để tìm kiếm, khóa, quản lý phiên và hỗ trợ đặt lại mật khẩu.

## v1.3.1 — World of Cosmetics Art Overhaul

Phát hành Production ngày 04/12/2026 từ tag `v1.3.1` và commit `a11f38d`. Migration 0006 đưa Shop Engine và danh mục 40 vật phẩm vào Production. [Deployment a11f38d](https://87ddc047.flappy-bird-bfw.pages.dev/)

- Thiết kế lại 40 vật phẩm của 10 bộ. Chim Lạc dùng sáu tư thế cánh khắc nổi. Chín bộ tiếp theo có chim, chướng ngại, nền và vệt chuyển động riêng.
- Cửa hàng hiển thị tranh từng bộ, độ hiếm và tiến độ sở hữu trong khung game. Thumbnail, xem trước và gameplay dùng chung hình ảnh.
- Đóng gói atlas cho web và Electron. Renderer hỗ trợ giảm chuyển động và tải ảnh thất bại. [Bảng so sánh trước/sau và kết quả kiểm thử](ART-OVERHAUL.md)

## v1.3.0 — World of Cosmetics

- Thêm Cửa hàng trong Kho Skin với 40 vật phẩm thuộc 10 bộ sưu tập và xem trước bằng Canvas.
- Mua lẻ và mua bộ bằng xu. Mua phần còn thiếu theo giá server, có lịch sử, retry cùng mã và ghi ledger nguyên tử.
- Thêm inventory, trang bị theo hồ sơ, sử dụng cosmetic đã lưu khi offline và báo cáo Cửa hàng trong Admin.
- Migration 0006 bổ sung catalog, quyền sở hữu và tổng xu đã tiêu. Quest Update chuyển sang v1.4.

## v1.2.4 — Poster Welcome Screen Update

- Thêm màn hình chào pixel arcade trong khung game với cảnh Canvas, chim vỗ cánh, mây trôi và tiêu đề pixel.
- Mở Hồ sơ và Xếp hạng từ màn hình chào. Chơi ngay chuyển sang READY và mới chuẩn bị phiên online.
- Giữ nút âm thanh dùng chung, hỗ trợ bàn phím, focus modal và tùy chọn giảm chuyển động.

## v1.2.3 — Classic Sound Effects Update

- Thay năm hiệu ứng cũ bằng ba MP3 do chủ dự án cung cấp. Wing theo flap hợp lệ, point theo điểm mới và hit theo va chạm kết thúc lượt.
- Tải sớm, giải mã và tái sử dụng buffer âm thanh. Mở khóa Web Audio từ thao tác người chơi và giới hạn số âm phát đồng thời.
- Giữ nút âm thanh và tùy chọn đã lưu. Tắt tiếng hoặc đặt lại lượt sẽ dừng các âm đang phát. Tài nguyên đã tải có thể phát offline, gói Electron đọc trực tiếp MP3 đi kèm.
- Bản cập nhật chỉ đổi âm thanh. Gameplay, Economy và schema D1 giữ nguyên.

## v1.2.2

- Đưa Hồ sơ, Kho Skin, Bảng xếp hạng, Nhiệm vụ và nút âm thanh vào khung game. Khi đang bay chỉ giữ nút âm thanh và điểm.
- Chuyển chỉnh biệt danh và tiến trình online vào Hồ sơ, màu chim và trang bị vào Kho Skin. Game Over hiển thị xu, XP và trạng thái xác minh cạnh nút chơi lại.
- Thêm kiểm thử bố cục dọc/ngang, focus khi đóng modal và ngăn thao tác trong modal kích hoạt game.

## v1.2.1

- Chờ phiên ghi điểm sẵn sàng khi bấm chơi online. Kiểm tra tuổi phiên dựa trên thời gian thực đã trôi qua trong trình duyệt.
- Tự tra lại kết quả sau khi mất phản hồi hoặc kết nối trở lại. Lượt sau có thể bắt đầu trong khi lượt trước đang được xác nhận. Game Over hiển thị trạng thái ghi điểm.

## Flappy Bird v1.2 Economy Update

- Thêm ví xu, XP, Level, tám danh hiệu, thưởng kỷ lục, các mốc điểm và cấp. Quà tri ân dựa trên thành tích online đã xác minh.
- Migration 0005 chốt lịch sử legacy, thêm settlement, ledger bất biến và các ràng buộc chống cộng trùng. Việc cấp thưởng cùng giao dịch với ghi điểm giúp xử lý retry và chơi đồng thời.
- HUD, Game Over, hồ sơ Tài sản/Cấp độ và bảng xếp hạng hiển thị tiến trình online. Hỗ trợ tra lại kết quả khi mất kết nối và phân vùng cache theo danh tính.
- Admin Kinh tế có thống kê, tra cứu giao dịch, rà soát bất thường, xem trước, thu hồi, khôi phục và nhật ký. CLI có lệnh đối soát chỉ đọc.

## v1.1.1 — Đăng nhập Admin

- Thêm đăng nhập mật khẩu trên alias Pages, công cụ tạo verifier cục bộ và lựa chọn chế độ Access tường minh.
- Migration 0004 bổ sung phiên Admin độc lập và giới hạn đăng nhập theo IP và tài khoản. Dashboard hỗ trợ đăng xuất một hoặc mọi thiết bị.
- API kiểm tra hostname, nguồn của thao tác ghi, thời hạn và thu hồi phiên. Nhật ký điều hành ghi tên Admin đã đăng nhập.

## v1.1 Foundation Update

- Thêm hồ sơ với avatar skin chim, mã công khai, kỷ lục, thứ hạng và trạng thái kết nối.
- Thêm thống kê điểm đã xác minh, biểu đồ 7/30 ngày và lịch sử phân trang. Lượt 0 điểm hợp lệ được tính, lượt bị ẩn được loại khỏi thống kê.
- Thêm mã khôi phục, phiên thiết bị độc lập và tùy chọn thu hồi phiên.
- Đồng bộ tiến độ skin legacy và trang bị giữa thiết bị theo revision. Có thể xác nhận nhập tiến trình đã có trên máy.
- Thêm Dashboard quản trị có xác minh Cloudflare Access, công cụ rà soát, phân trang, thao tác có xác nhận và nhật ký nguyên tử.
- Migration bổ sung phiên và mã công khai cho người chơi cũ. Dữ liệu điểm tiếp tục lưu trong schema hiện có.
- Bổ sung kiểm thử hồi quy API, migration, quản trị và các luồng hai trình duyệt.
