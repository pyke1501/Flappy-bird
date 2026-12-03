# Flappy Bird v1.2 Economy Update

## Tiến trình người chơi

Một lượt Classic online đã hoàn tất replay verification được 1 xu mỗi điểm. Lượt có điểm nhận `5 + 2 × điểm` XP. Lượt 0 điểm vẫn tính vào thống kê, có settlement 0 và không sinh giao dịch tài sản. Kỷ lục **dương** cao hơn mốc đã xử lý được 20 xu.

| Mốc trong cùng lượt | 10 | 25 | 50 | 100 | 200 |
|---|---:|---:|---:|---:|---:|
| Xu một lần | 30 | 75 | 150 | 300 | 600 |

Ngưỡng XP của cấp L bằng `25 × (L − 1) × (L + 2)`. Bước tiếp theo cần `100 + 50 × (L − 1)` XP. Mỗi cấp mới từ 2 nhận `10 × cấp` xu. Mốc 10/20/30/50/75/100 nhận thêm lần lượt 100/250/500/1.000/2.500/5.000 xu. Các mốc cộng dồn. Lượt 50 điểm đầu tiên nhận 345 xu, 105 XP, đạt cấp 2 với tiến trình 5/150.

| Cấp bắt đầu | Danh hiệu |
|---:|---|
| 1 | Chim non |
| 5 | Chim tập bay |
| 10 | Phi công tập sự |
| 20 | Phi công chuyên nghiệp |
| 30 | Bậc thầy bầu trời |
| 50 | Vua bầu trời |
| 75 | Huyền thoại |
| 100 | Bất tử |

Cấp tiếp tục tăng sau 100. Xếp hạng dùng điểm, thời điểm đạt và ID theo quy tắc Foundation. Xu, XP và danh hiệu không tác động đến vật lý. Cấu hình phát hành nằm trong `economy_rules` và `economy_milestones`; API chỉ đọc. `daily_base_coin_cap` mặc định NULL. Khi có giá trị, chỉ xu vượt cột trong ngày UTC+7 bị giới hạn. Việc thu hồi không mở lại hạn mức đã dùng.

## Mốc kích hoạt và quà tri ân

Migration 0005 chốt tập điểm đã có và lắp trigger thưởng trong cùng lần nâng schema. `activated_at` là đồng hồ D1 của môi trường. Thứ tự commit và tập ID trong `economy_legacy_scores` phân cách hai thời kỳ, kể cả các lượt hoàn tất cùng mili giây hoặc request đang chạy trên Worker cũ. Session mở trước migration và ghi điểm sau migration nhận thưởng theo lượt mới.

Mỗi người có tổng điểm verified dương tại mốc chốt nhận một `LEGACY_GRANT`, với xu bằng min(tổng, 5.000), XP bằng min(2 × tổng, 10.000). Điểm đã ẩn bị loại theo trạng thái lúc chốt. Người đang bị khóa vẫn được ghi nhận lịch sử hợp lệ. Lưu tổng nguồn, điểm cao nhất và khóa giao dịch cố định theo Player ID. Đặt mốc điểm/cấp đã xử lý tương ứng trước khi mở thưởng thường. Đóng thông báo tri ân chỉ lưu trạng thái trình bày trên thiết bị.

## Schema và settlement

| Bảng | Nội dung |
|---|---|
| `player_wallets` | Một hàng mỗi Player ID, số dư, XP, tổng đã phát hành cho ví, thu hồi ròng, revision và mốc thưởng cao nhất |
| `economy_settlements` | Một hàng mỗi session ghi điểm, cấp trước/sau, điểm, phiên bản, trạng thái thu hồi và số retry quan sát được |
| `economy_transactions` | Ledger bất biến. Khóa chính xác định được từ nghiệp vụ. Giao dịch điều chỉnh liên kết giao dịch gốc và operation |
| `economy_operations` | Nhật ký quản trị tài sản, có người thao tác, lý do, revision, trạng thái trước và nguồn |
| `economy_legacy`, `economy_legacy_scores` | Tổng nguồn mỗi người và tập session đã có lúc chốt |
| `economy_rules`, `economy_milestones` | Quy tắc và ngưỡng phiên bản 1.2 |

View `economy_wallet` tính Level từ XP. Căn bậc hai dùng thương nguyên `total_xp / 25` trước khi lấy phần nguyên. Schema STRICT và CHECK giới hạn số dư cùng bộ đếm trong khoảng nguyên an toàn JavaScript. Bài test bao phủ hai phía các ngưỡng cấp, cả cấp cao hơn 100.

Mỗi dòng ledger có threshold là claim vĩnh viễn, unique theo (người chơi, loại, ngưỡng). Mốc đã xử lý của legacy được nén vào high-water marks. Số dư bằng tổng delta xu, total XP bằng tổng delta XP. Thưởng khôi phục giảm thu hồi ròng. Lifetime spent bằng 0 trong phiên bản này.

Worker kiểm tra cookie, trạng thái ban, chủ sở hữu session, thời hạn và replay trước khi ghi điểm. D1 kiểm tra lại trạng thái mở và ban khi ghi. Trigger trên scores ghi settlement, phát sinh các dòng ledger, cập nhật ví, XP và các mốc. Trigger Foundation đóng session và cập nhật điểm tốt nhất trong cùng giao dịch. Lỗi SQL rollback toàn bộ lần ghi. Hai request không thể chia sẻ một quyền nhận thưởng. Hide/Restore chỉ thay đổi trạng thái điểm. D1 chạy batch theo thứ tự trong một transaction. [Tài liệu D1](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

## API và đồng bộ

- `POST /api/game/finish` giữ score, record, rank và thêm verified, rewards, economy. Retry sau commit giữ HTTP 409 của v1.1.1. Tra kết quả theo session để xác định kết quả đã commit.
- `GET /api/economy/me`, `transactions`, `rules`, `settlements/:id` yêu cầu cookie người chơi. Ledger chia trang 20 dòng, lọc asset, kind và since. Các đường dẫn rút gọn cùng tiền tố `/api/economy/`.
- `GET /api/profile/me` trả thêm economy. API bảng xếp hạng thêm level, titleId, titleName bằng JOIN.
- `/api/admin/economy/` hỗ trợ GET overview, players, transactions, settlements/:id, rules, audit và POST revoke/restore. Tất cả đi qua kiểm tra Admin v1.1.1.
- Ví được đồng bộ theo danh tính. Cache trên thiết bị chỉ dùng hiển thị, phân vùng theo mã hồ sơ. Khi đổi người, response cũ bị bỏ qua. Lượt ngoại tuyến giữ tiến trình local và skin. Chỉ settlement phía server có thể làm tăng tài sản.
- Game Over tách kết quả theo lượt. Khi mất response, mở chi tiết phần thưởng và chọn **Kiểm tra lại**. Client tra settlement trước và chỉ gửi lại replay của session còn hiệu lực nếu server chưa tìm thấy.

## Điều chỉnh và hiệu năng

Admin xem trước nguồn, breakdown, số dư, XP, cấp và danh hiệu sau thao tác. Cơ chế tự động chỉ nhận lượt dương gần nhất theo thứ tự commit của người chơi. Mọi nguồn có lượt dương về sau chuyển sang rà soát vì các lượt ấy có thể chứng minh mốc hoặc phụ thuộc XP. Điều chỉnh đảo toàn bộ dòng gốc của settlement. Legacy grant và thao tác cấp tùy ý nằm ngoài API. Revision, trạng thái nguồn và phụ thuộc được kiểm tra trong trigger; operation, ledger đối ứng và biến động ví cùng commit. Không xóa claim hay hạ mốc thưởng khi thu hồi. Các bước trong [hướng dẫn Admin](ADMIN-GUIDE.md).

Ledger có index theo người/thời gian, session, nguồn, thời gian/loại, operation/nguồn và claim. Ví có index số dư và XP. Settlement có index chủ sở hữu và thứ tự lượt dương. Trang tổng quan tổng hợp ở D1. Phân bố cấp và tổng tài sản toàn hệ thống cần quét ví. Tổng hợp theo kỳ có chi phí tăng theo lượng giao dịch. Kiểm tra sổ sách qua CLI hoặc file SQL dưới đây. Audit toàn bộ phù hợp chạy theo yêu cầu.

## Kiểm thử và triển khai

Chạy từ thư mục dự án bằng CMD, Node có node:sqlite, Chrome và Wrangler 4. Lệnh browser cục bộ dùng SQLite trong bộ nhớ và hai thư mục Chrome tạm.

```cmd
npm.cmd test
npm.cmd run test:browser
npx.cmd --yes wrangler@4 d1 migrations apply flappy-bird-preview --local --env preview --persist-to .wrangler/v12-local
node scripts/build-online.mjs
```

Trước khi triển khai, đối chiếu project flappy-bird, nhánh leaderboard-preview và binding DB trỏ tới 061d087a-1043-43da-9a97-3e764ba98e91. Lấy bookmark trước migration; xác nhận bốn tên Secret Admin Preview.

```cmd
npx.cmd --yes wrangler@4 d1 time-travel info flappy-bird-preview --env preview
npx.cmd --yes wrangler@4 d1 migrations list flappy-bird-preview --remote --env preview
npx.cmd --yes wrangler@4 d1 migrations apply flappy-bird-preview --remote --env preview
npx.cmd --yes wrangler@4 d1 migrations list flappy-bird-preview --remote --env preview
npx.cmd --yes wrangler@4 pages secret list --project-name flappy-bird --env preview
node scripts/build-online.mjs
npx.cmd --yes wrangler@4 pages deploy web-build --project-name flappy-bird --branch leaderboard-preview
set TEST_ECONOMY_PREVIEW=1
node tests/browser-online.mjs
set TEST_ECONOMY_PREVIEW=
```

Kịch bản HTTPS tạo hai hồ sơ thử mới trên Preview, kiểm tra khôi phục, hoàn thành song song và retry. Khi nghiệm thu Admin, đăng nhập tại alias và chỉ dùng settlement của hồ sơ thử. Chụp trạng thái trước, thu hồi, tải lại ví trên thiết bị thứ hai, khôi phục và đối chiếu nhật ký cùng hai giao dịch đối ứng. Thử lại mã thao tác cũ và kiểm tra ví giữ nguyên.

## Production và rollback

Ngày 03/12/2026, kiểm tra chỉ đọc thấy Production phục vụ giao diện Foundation, deployment `19051444-6398-40b9-a0b6-948315eb8532`. D1 Production còn thiếu 0004 và 0005. Chưa chứng thực v1.1.1 trên Production. Trước khi phê duyệt v1.2, xác nhận phiên bản đang chạy, backup/bookmark Production, triển khai và nghiệm thu riêng v1.1.1 với 0004 cùng cấu hình Admin Production. Sau đó nghiệm thu Preview v1.2, đánh giá chi phí backfill theo kích thước dữ liệu Production và thống nhất thời điểm chốt trước khi áp dụng 0005.

Rollback ứng dụng về bản v1.1.1 đã kiểm chứng của cùng môi trường. Giữ schema 0005, trigger và ledger. Worker cũ vẫn ghi điểm qua scores, nên vẫn chốt thưởng trong thời gian rollback; người chơi thấy kết quả khi trở lại v1.2. Không chạy lại snapshot legacy trên dữ liệu mới. Đối soát sau rollback rồi sau khi triển khai lại. D1 Time Travel là phục hồi toàn database, có thể làm mất lượt chơi sau bookmark và cần phê duyệt riêng.

## Biên bản bàn giao Preview

Deployment cuối `d2641955-1b4b-49ee-8d11-b40be183b052`, project flappy-bird, nhánh leaderboard-preview. [Game Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/) · [Admin Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/admin/).

**Mã nguồn.** Nhánh làm việc `feature/economy-v1.2` chứa cả thay đổi v1.1.1 trước đó. Chưa commit hoặc push Git. Bản sao trước khi chỉnh sửa nằm ở `backups/v111-restorable.zip` ngoài build. Phần mới chính gồm migration 0005, `server/economy.mjs`, `economy.js`, `server/admin-economy.js`, `scripts/economy-audit.sql` và `tests/economy.test.mjs`. Các điểm tích hợp gồm Worker, API Foundation/Admin, HUD, Game Over, bảng xếp hạng, hồ sơ, CLI, build và danh sách tài nguyên desktop. Bộ test Foundation dùng thêm schema 0004–0005 vì API hồ sơ giờ trả kèm ví. Các assertion hồi quy cũ vẫn được chạy.

**D1.** Trước migration ghi nhận 22 người chơi và 139 điểm trên Preview. Snapshot có 139 điểm, sinh 8 quà tri ân với tổng 851 xu và 1.702 XP. Sau migration Wrangler trả “No migrations to apply!”. Bookmark Preview trước migration là `00000011-00000000-00005136-5a7ac057438b1091c77939bb40e08ab4`. Lần đối soát sau hai thiết bị thử trên deployment cuối trả 0 dòng bất nhất, đọc 467 hàng, ghi 0 hàng, thời gian SQL 0,6415 ms.

| Phạm vi | Lệnh / cách kiểm tra | Trạng thái và kết quả |
|---|---|---|
| Node, SQLite, Foundation và Economy | `npm.cmd test` | PASS 28/28. Bao phủ A–H theo công thức, cap ngày Việt Nam, ranh giới cấp, claim, legacy, hide, ban, idempotency, rollback lỗi SQL, hai phiên Admin cạnh tranh và đối soát. |
| Giao diện Chrome cục bộ | `npm.cmd run test:browser` | PASS. Hai hồ sơ Chrome, 7 viewport, 6 tab hồ sơ. Chữ được đo trong hồ sơ ≥ 5,58:1; cột biểu đồ ≥ 7,25:1. Đã chạy luồng Access, password, tra ví, thu hồi/khôi phục, nhật ký, quà legacy, Level Up và kết quả lượt cũ đến muộn. |
| Runtime Pages | `node tests/pages-smoke.mjs` với Miniflare đang chạy | PASS. D1 local 0001–0005, hồ sơ, verify replay, leaderboard, settlement 0 điểm và Admin khóa khi thiếu cấu hình. |
| HTTPS sau deploy | `TEST_ECONOMY_PREVIEW=1` rồi `node tests/browser-online.mjs` | PASS. Hai hồ sơ Chrome thử mới, ví ban đầu, khôi phục danh tính, hoàn tất hai session đồng thời, retry 409, cùng số dư/XP, ledger, cấp và bảng điểm. |
| Kiểm soát truy cập HTTPS | GET trên alias và hostname deployment | PASS. Alias Admin trả 200 trang đăng nhập. API ví và API Admin Economy không có cookie trả 401. Hostname deployment trả 403 khi mở Admin. Các phản hồi trên có no-store. |
| Đăng nhập Admin thật, thu hồi/khôi phục trên Preview | Cần chủ dự án dùng thông tin đăng nhập đã thiết lập | NOT TESTED. Luồng tương ứng đã chạy trên fixture cục bộ. Chỉ dùng settlement của tài khoản thử khi nghiệm thu. |
| Thiết bị vật lý, bàn phím ảo hệ điều hành, mất Worker vật lý đúng lúc commit, tải kéo dài và CPU Worker thực tế | Chưa đo | NOT TESTED. Các phép thử viewport, retry sau commit và lỗi SQL cục bộ đã chạy riêng. |

**Lỗi phát hiện trong nghiệm thu.** D1 từ chối truy vấn đối soát ban đầu vì vượt giới hạn nhánh SELECT kết hợp. Đã chia thành nhóm CTE và xác minh cả đối soát lẫn truy vấn dấu hiệu bất thường trên D1 Preview. Bộ test Chrome cũng giúp phát hiện và sửa selector đụng tên hàm ở kịch bản kiểm thử Admin.

**Hiệu năng và tính toàn vẹn.** Build `web-build` có 12 file, tổng 267.880 byte chưa nén. Ba lượt đo cục bộ (0 điểm, lần đầu 1 điểm, lặp lại 1 điểm) dùng 10, 10 và 9 prepared statement từ Worker cho cả request finish, trung bình 9,7; chưa tính lệnh nội bộ trigger. EXPLAIN xác nhận lịch sử của một ví dùng index `economy_tx_owner`. Chưa có số đo CPU Worker hoặc chi phí thực của từng settlement trên Production. SHA-256 trước/sau trùng nhau cho `flight.js`, `skins.js` và migration 0001–0004.

Ảnh nghiệm thu dùng dữ liệu thử ở `artifacts/economy-v12/`, gồm desktop, mobile, Game Over, Level Up, quà legacy, hồ sơ Tài sản/Cấp độ, bảng xếp hạng và Admin Economy. Bốn Secrets Preview đã được xác minh theo tên. Toàn bộ thao tác ghi Cloudflare trong đợt này chỉ nhắm Preview.
