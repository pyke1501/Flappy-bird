# Flappy Bird v1.1 Foundation Update

## Hồ sơ và thống kê

Nút Hồ sơ mở bốn tab Tổng quan, Thống kê, Bảo mật và Đồng bộ. Hồ sơ có avatar theo skin chim, mã công khai, ngày tham gia, hai kỷ lục local và online, thứ hạng ngày/tuần/mọi thời đại. Biệt danh dùng chung API với ô nhập hiện có.

Thống kê truy vấn điểm đã xác minh đang hiển thị trong `scores`. Lượt 0 điểm có thời lượng hợp lệ được tính. Lượt chưa kết thúc, bị từ chối, bị ẩn hoặc gửi lại không làm tăng thống kê. Thời lượng dựa vào số tick mà bộ mô phỏng đã xác minh. Ngày bắt đầu lúc 00:00 giờ Việt Nam, tuần bắt đầu thứ Hai. Khoảng 7 hoặc 30 ngày bao gồm ngày hiện tại. Lịch sử riêng phân trang 20 lượt, biểu đồ hỗ trợ 7 và 30 ngày và điền giá trị 0 cho ngày trống.

## Kiến trúc và migration

Worker Pages Advanced Mode dùng binding `DB`. Bản build gộp logic mô phỏng, catalog skin, module Foundation và quản trị vào `web-build/_worker.js`. Mã quản trị được phục vụ qua Worker sau bước xác thực.

Áp dụng `0003_foundation.sql` sau hai migration gốc. Migration bổ sung:

- `player_profiles` mã công khai ngẫu nhiên 96 bit với ràng buộc UNIQUE.
- `player_auth_sessions` phiên thiết bị với hash duy nhất, ngày hết hạn và thời điểm thu hồi.
- `player_recovery_credentials` hash SHA-256 của mã khôi phục đang hoạt động.
- `player_sync_state` revision, tiến độ, tập skin và trang bị của mỗi hồ sơ.
- `admin_audit_logs` thao tác quản trị và trigger áp dụng thay đổi trong cùng giao dịch.
- Index `auth_sessions_player`, `scores_profile_history`, `sessions_status_completed`, `scores_review` và `admin_audit_recent`.

Migration tạo hồ sơ và phiên thiết bị từ người chơi hiện có. Cookie cũ tiếp tục dùng được tới hạn gốc. Không cần sao chép điểm sang bảng thống kê. Các kết quả cũ có ngay trong thống kê, thứ hạng tiếp tục dùng `period_bests`. Wrangler ghi phiên bản migration vào `d1_migrations`; chạy lại khi đã áp dụng sẽ bỏ qua migration.

## Khôi phục và đồng bộ

Cookie `__Host-flappy` dùng Secure, HttpOnly, SameSite=Strict. Worker lưu hash của credential 256 bit. Mã khôi phục dùng 192 bit ngẫu nhiên và được trả đúng lúc tạo. Lưu mã bên ngoài game. Có thể dùng lại cho đến khi thu hồi hoặc thay mã. Khi chuyển hồ sơ, cần xác nhận và thiết bị khác giữ nguyên phiên hiện có. Danh tính bị khóa không thể khôi phục. Nếu mất cả mã và mọi phiên, biệt danh không đủ để khôi phục.

Thiết bị có thể giữ skin và tiến độ cũ trong dữ liệu local trước khi bấm **Nhập tiến trình cũ vào hồ sơ này**. Tiến độ đã gắn với hồ sơ được lưu theo mã công khai trên máy. Khi chuyển sang hồ sơ khác, phần đã gắn với hồ sơ trước chỉ được dùng lại khi quay về đúng hồ sơ. Nhập tiến trình legacy một lần trên cùng dữ liệu trình duyệt.

Đồng bộ schema v1 hợp nhất tập skin và lấy mốc một lượt lớn nhất, tối đa 61. Trang bị phải là skin hợp lệ và đã mở. Mỗi thay đổi được chấp nhận tăng revision, với thời điểm do máy chủ đặt. Khi xung đột, client tải trạng thái mới, hợp nhất và thử lại hữu hạn. Thứ tự các bản ghi được server chấp nhận quyết định trang bị cuối cùng.

Dữ liệu legacy là tiến trình thẩm mỹ chưa xác minh. API đồng bộ chỉ chấp nhận schema tiến trình và trang bị. Danh tính, biệt danh, điểm đã xác minh, thứ hạng, phiên thiết bị và mã khôi phục thuộc server. Âm thanh, lịch sử, kỷ lục local và trạng thái vòng lặp chơi thuộc thiết bị. Điểm online tiếp tục đến từ replay; lượt offline lưu local.

## API

| Phương thức | URL | Chức năng |
|---|---|---|
| GET | `/api/profile/me` | Hồ sơ, tổng quan thống kê, thứ hạng |
| GET | `/api/profile/stats?period=all&days=7` | Thống kê theo kỳ và dữ liệu biểu đồ |
| GET | `/api/profile/history?page=1` | Lịch sử riêng, tối đa 20 lượt/trang |
| GET | `/api/auth/recovery/status` | Trạng thái mã |
| POST | `/api/auth/recovery/create`, `/revoke`, `/restore` | Tạo lại, thu hồi hoặc dùng mã |
| GET | `/api/auth/devices` | Liệt kê phiên đang hoạt động |
| POST | `/api/auth/devices/revoke`, `/revoke-others` | Thu hồi phiên khác |
| POST | `/api/auth/logout` | Thu hồi phiên hiện tại |
| GET, POST | `/api/sync/state` | Đọc và ghi dữ liệu legacy theo revision |
| GET, POST | `/api/admin/*` | Xem và quản trị với Cloudflare Access |

Các API cập nhật Foundation yêu cầu Origin cùng trang. Endpoint cũ hỗ trợ client HTTP cũ không gửi Origin. Xem [hướng dẫn quản trị](ADMIN-GUIDE.md) cho kiểm tra Access và các thao tác điều hành.

## Phát triển và kiểm thử

```powershell
npm.cmd test
npm.cmd run test:browser
npx.cmd wrangler@4 d1 migrations apply flappy-bird-preview --local --env preview --persist-to .wrangler/foundation-v11
$localState = Join-Path (Get-Location).Path '.wrangler/foundation-v11'
$runtimeRoot = Join-Path ([IO.Path]::GetTempPath()) ('flappy-v11-runtime-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $runtimeRoot | Out-Null
Copy-Item -LiteralPath web-build -Destination $runtimeRoot -Recurse
npx.cmd wrangler@4 pages dev "$runtimeRoot/web-build" --port 8798 --ip 127.0.0.1 --d1 DB=061d087a-1043-43da-9a97-3e764ba98e91 --persist-to $localState
```

Khi Pages dev đang chạy, mở terminal khác trong dự án, đặt `$env:PAGES_SMOKE_PORT='8798'` và chạy `node tests/pages-smoke.mjs`. Smoke test này dùng bản sao tạm của build với binding D1 Preview **cục bộ**. Trên máy phát triển, chỉ định đường dẫn DB tuyệt đối để tránh đọc nhầm thư mục lưu của Wrangler.

Các bài test Node dùng SQLite trong bộ nhớ. Kiểm thử browser khởi tạo hai thư mục Chrome tạm. Có thể đặt `CHROME_BIN` khi Chrome ở đường dẫn khác. Đặt `TEST_FOUNDATION_PREVIEW=1` để chạy kịch bản Foundation trên alias Preview HTTPS. Kịch bản này tạo người chơi và điểm thử qua API thật.

## Preview

Xác nhận project `flappy-bird`, nhánh `leaderboard-preview` và D1 `flappy-bird-preview` ID `061d087a-1043-43da-9a97-3e764ba98e91`.

```powershell
npx.cmd wrangler@4 d1 migrations apply flappy-bird-preview --remote --env preview
npx.cmd wrangler@4 d1 migrations list flappy-bird-preview --remote --env preview
node scripts/build-online.mjs
npx.cmd wrangler@4 pages deploy web-build --project-name flappy-bird --branch leaderboard-preview
```

[Alias Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/) phục vụ nghiệm thu trước khi phát hành.

## Production và rollback

Sau khi được chủ dự án phê duyệt, xác nhận bảng, số hàng và binding Production. Xuất bản sao hoặc ghi mốc Time Travel trước migration. Xác nhận tên database `flappy-bird-production` và ID `d5bfab2e-894b-47c2-924b-ef8097da14c4`, Access, hostname và biến môi trường đúng. Dùng lệnh sau sau khi hoàn tất nghiệm thu Preview.

```powershell
npx.cmd wrangler@4 d1 migrations apply flappy-bird-production --remote
node scripts/build-online.mjs
npx.cmd wrangler@4 pages deploy web-build --project-name flappy-bird --branch main
```

Xác minh trang chính thức, cookie cũ, bảng xếp hạng, hồ sơ và các endpoint quản trị sau khi phát hành. Theo dõi lỗi Worker và chỉ số D1. Khi cần rollback, chuyển về deployment ứng dụng đã biết hoạt động và giữ migration bổ sung. Bản v1.0 chỉ hiểu credential gốc, nên thiết bị được cấp mới qua khôi phục v1.1 cần chờ khôi phục phiên bản v1.1. Cookie gốc đã thu hồi trên v1.1 vẫn có thể được v1.0 nhận diện trong thời gian ứng dụng rollback. Cân nhắc điều này khi xử lý sự cố xác thực. Phục hồi toàn bộ D1 có thể bỏ các lượt chơi phát sinh sau mốc sao lưu.

## Hiệu năng và giới hạn

Đồng bộ nền gộp thay đổi trong 1,2 giây, gửi tiến độ mỗi lượt sau khi kết thúc và giới hạn thử lại khi có xung đột. Thống kê cá nhân, biểu đồ và lịch sử đọc theo chỉ mục chủ sở hữu, trạng thái xác minh và khoảng ngày. Lịch sử giới hạn 20 lượt mỗi trang. Thời điểm thiết bị dùng gần nhất chỉ cập nhật tối đa mỗi giờ. Thống kê theo kỳ quét điểm của người chơi; vị trí cá nhân và tổng quan admin tốn nhiều hàng hơn khi bảng tăng. Trang quản trị tải theo yêu cầu và phân trang. Khi lưu lượng tăng, đo hàng đọc/ghi bằng D1 analytics trước khi cân nhắc tổng hợp ngày, dọn phiên hết hạn và bộ đếm cũ. Replay payload không được lưu sau xác minh. Các chỉ số CPU Worker theo lượt cần đo riêng trong môi trường vận hành.

Tài liệu Cloudflare [Pages Advanced Mode](https://developers.cloudflare.com/pages/functions/advanced-mode/), [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) và [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
