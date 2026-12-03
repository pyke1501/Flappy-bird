# Quản trị Flappy Bird v1.1

Trang `/admin/` và toàn bộ `/api/admin/*` yêu cầu ứng dụng Cloudflare Access đúng môi trường. Khi cấu hình thiếu, Worker trả 403. Trang, CSS và JavaScript quản trị được giữ trong Worker để cùng qua bước xác thực.

## Cấu hình có phê duyệt

1. Chọn hostname quản trị dự kiến thuộc môi trường Pages. Cấu hình ứng dụng Access self-hosted bảo vệ cả đường dẫn `/admin` và `/admin/*`, cùng `/api/admin` và `/api/admin/*`. Đặt chính sách Allow cho các email quản trị. Dùng cùng Application Audience cho tất cả đường dẫn quản trị trong môi trường đó.
2. Trong cấu hình server của deployment Preview hoặc Production, đặt các biến tương ứng:

   | Biến | Giá trị |
   |---|---|
   | `ADMIN_HOST` | Hostname chính xác, không kèm giao thức |
   | `ACCESS_ISSUER` | Team URL HTTPS có đuôi `.cloudflareaccess.com` |
   | `ACCESS_AUD` | Application Audience của đúng ứng dụng Access |
   | `ADMIN_EMAILS` | Email được phép, phân cách bằng dấu phẩy |

3. Truy cập bằng tài khoản đã cấp quyền. Worker kiểm tra hostname HTTPS, chữ ký RS256 bằng khóa của issuer cấu hình, issuer, audience, thời hạn và email được phép trên từng request. Alias hoặc URL deploy khác hostname cấu hình bị chặn. Kiểm tra từng môi trường riêng. [Hướng dẫn Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

## Thao tác

- **Tổng quan** thống kê danh tính đã tạo, lượt đã xác minh đang hiển thị, số lượt bị từ chối được lưu, điểm đang ẩn và số người chơi có lượt gần đây. Hoạt động gần đây phản ánh lượt đã hoàn tất. Biểu đồ có kỳ 7 hoặc 30 ngày.
- **Người chơi** tìm theo mã hoặc biệt danh, lọc trong 7 ngày hoặc người đã khóa, sắp xếp và mở chi tiết. Khóa loại người chơi khỏi bảng xếp hạng và chặn xác thực. Mở khóa khôi phục quyền dùng các phiên còn hiệu lực.
- **Bảng xếp hạng** liệt kê kết quả theo trạng thái. Ẩn hoặc khôi phục cập nhật ngay thống kê và thành tích của người chơi qua cùng giao dịch D1.
- **Anti-cheat** hiển thị những phiên đã được lưu với trạng thái từ chối. Số liệu chỉ bao gồm lý do thực đã lưu, hiện tại chủ yếu là replay hoặc thời lượng không hợp lệ.
- **Nhật ký quản trị** hiển thị các thay đổi trong 90 ngày. Ghi log và thay đổi đối tượng dùng cùng trigger. Truy vấn xem nhật ký giới hạn phân trang, dữ liệu quá hạn được dọn khi có thao tác quản trị tiếp theo.

Các thao tác có bước xác nhận và yêu cầu lý do 3–240 ký tự. Khi nhận lỗi xác thực, tải lại trang qua đúng hostname, kiểm tra tài khoản Access, issuer, AUD và email phía server. Khi khóa ký vừa xoay, Worker có thể giữ bộ khóa cũ trong tối đa 5 phút.

## CLI

Dùng `CF_ACCOUNT_ID`, `CF_DATABASE_ID` và `CF_D1_TOKEN` ở môi trường tiến trình. Giá trị `CF_ADMIN_IDENTITY` xác định người vận hành CLI trong nhật ký, với tiền tố `cli:`. Chỉ dùng token với đúng account và database. CLI xác thực với API Cloudflare bằng token của người vận hành.

```powershell
node scripts/admin.mjs rejected
node scripts/admin.mjs review
node scripts/admin.mjs hide SESSION_ID "Lý do ẩn"
node scripts/admin.mjs restore SESSION_ID "Lý do khôi phục"
node scripts/admin.mjs ban PLAYER_ID "Lý do khóa"
node scripts/admin.mjs unban PLAYER_ID "Lý do mở khóa"
node scripts/admin.mjs rename PLAYER_ID "Tên mới" "Lý do đổi tên"
```

Các lệnh ghi yêu cầu migration `0003_foundation.sql`. Tài khoản có quyền ghi D1 trực tiếp cần được giới hạn ở người vận hành đã được cấp quyền vì lệnh SQL tùy ý có thể bỏ qua giao diện và nhật ký của ứng dụng.
