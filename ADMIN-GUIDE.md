# Quản trị Flappy Bird

## Tài khoản v1.3.2

Tab **Tài khoản** liệt kê hồ sơ khách và đã đăng ký, phiên hoạt động và số lần xác thực sai. Nhập lý do để thu hồi phiên hoặc khóa/mở khóa. Xác minh quyền sở hữu qua quy trình nội bộ trước khi cấp mã đặt lại. Mã hiện một lần, hết hạn sau 15 phút và dùng trong luồng **Quên mật khẩu**. [Kiến trúc tài khoản](AUTH-ARCHITECTURE.md)

## Cửa hàng v1.3.0

Mở **Cửa hàng** để xem catalog, giá, trạng thái bán, số lượt mua, xu đã tiêu, vật phẩm phổ biến và sai lệch đối soát. **Giao dịch mua** và **Kho đồ** tra theo mã hồ sơ, có phân trang. Mỗi giao dịch có mã mua, phiên bản catalog và delta ledger tương ứng.

Chỉnh giá hoặc ngừng bán phát hành theo catalog version qua migration bổ sung đã duyệt. Khi thu hồi thưởng mà ví thiếu xu do đã mua vật phẩm, đối chiếu nguồn và lịch sử rồi xử lý theo phê duyệt. Cửa hàng Admin là màn hình chỉ đọc.

## Kinh tế v1.2

Sau khi đăng nhập, mở **Kinh tế**. Tổng quan cho biết xu lưu hành (tổng ví), xu phát hành ban đầu, thu hồi ròng, tổng XP, số chủ ví có tài sản và phân bố cấp. Biểu đồ 7/30 ngày tính theo ngày Việt Nam. Khôi phục là đối ứng của thu hồi. Chỉ số số thao tác đếm operation; số giao dịch đếm từng dòng ledger, nên một lần thu hồi có thể tạo nhiều dòng.

- **Tài sản** hỗ trợ tìm biệt danh hoặc mã công khai, phân trang và sắp xếp theo số dư hoặc XP. Mở biệt danh để xem ledger, quyền thưởng, settlement hoặc nhật ký điều chỉnh của người đó. Cột hoạt động gần nhất xét hồ sơ, thiết bị, lượt chơi và ví.
- **Giao dịch** cho biết nguồn và giá trị từng khoản. Mở mã lượt để xem điểm, các mốc đã nhận, dự kiến xu/XP sau điều chỉnh, Level và danh hiệu. Điền lý do rồi xác nhận. Nếu có lượt dương về sau, hệ thống yêu cầu rà soát phụ thuộc. Chỉ lượt dương mới nhất có thể thu hồi hoặc khôi phục tự động. Trường hợp bị khóa cần đối chiếu lịch sử trước khi quyết định xử lý tiếp.
- **Nhật ký điều chỉnh** hiển thị danh tính quản trị, thời điểm, lý do, biến động trước/sau và mã lượt. Kiểm tra từng dòng nguồn và dòng đối ứng trong ledger. Sổ tài sản giữ lịch sử độc lập với thời hạn 90 ngày của nhật ký điều hành Foundation.
- **Cần rà soát** hiển thị tín hiệu số kỷ lục, tần suất lượt, xu, session mở, retry và điều chỉnh lặp. Kết hợp replay, nguồn thưởng và lịch sử tài khoản trước khi đưa ra kết luận.
- **Quy tắc** hiển thị thông số chỉ đọc. Hide/Restore điểm và Ban/Unban giữ nguyên ví. Admin chỉ được đảo hoặc khôi phục nguồn đã chọn theo giá trị server tính.

Chạy `node scripts/admin.mjs economy-audit` với cấu hình CLI đúng database, hoặc thực hiện truy vấn trong [economy-audit.sql](scripts/economy-audit.sql). Kết quả rỗng nghĩa là các phép đối chiếu đã chạy không phát hiện chênh lệch. Nếu có dòng, lưu loại lỗi, ID nguồn, bookmark D1 và thời điểm. Kiểm tra settlement, lịch sử thao tác và tổng delta của người đó trước khi điều chỉnh. Sửa sự cố qua giao dịch có nguồn hoặc migration được phê duyệt; giữ nguyên lịch sử ledger. Xem [công thức và quy trình triển khai v1.2](ECONOMY-UPDATE.md).

Trên Preview, mở [Flappy Bird Admin](https://leaderboard-preview.flappy-bird-bfw.pages.dev/admin/). Chế độ `password` chạy trên tên miền Pages hiện có, chỉ dùng Worker và D1. Chế độ `access` dùng ứng dụng Cloudflare Access hiện có. Worker chọn đúng một chế độ và trả 403 khi thiếu cấu hình xác thực. Cả hai chế độ đều kiểm tra hostname HTTPS trước khi phục vụ tài nguyên quản trị.

## Thiết lập mật khẩu trên Preview

1. Tự chọn tên đăng nhập từ 1–64 ký tự ASCII gồm chữ, số, dấu chấm, gạch ngang hoặc gạch dưới. Dùng trình quản lý mật khẩu để tạo và lưu mật khẩu riêng dài ít nhất 16 ký tự (tối đa 256 đơn vị UTF-16).
2. Trong terminal riêng ở thư mục dự án chạy `node scripts/admin-password.mjs`. Nhập mật khẩu hai lần tại lời nhắc ẩn. Công cụ in một verifier duy nhất để sao chép sang Cloudflare. Giữ cả verifier và mật khẩu ngoài Git, log, báo cáo và lịch sử lệnh.
3. Vào **Workers & Pages → flappy-bird → Settings → Variables and Secrets**, chọn **Preview**, thêm bốn mục dưới đây. Có thể dùng loại **Secret** cho cả bốn để quản lý trong Dashboard khi deploy bằng Wrangler.

   | Tên | Giá trị Preview |
   |---|---|
   | `ADMIN_AUTH_MODE` | `password` |
   | `ADMIN_HOST` | `leaderboard-preview.flappy-bird-bfw.pages.dev` |
   | `ADMIN_USERNAME` | Tên vừa chọn, phân biệt chữ hoa và thường |
   | `ADMIN_PASSWORD_HASH` | **Secret** chứa nguyên dòng verifier do công cụ tạo |

4. Lưu và triển khai mới đúng nhánh Preview để kích hoạt bindings. Truy cập alias ở trên, nhập tên và mật khẩu rồi chọn **Đăng nhập**. URL có tiền tố mã deployment sẽ bị chặn. Khi gặp 403 hãy đối chiếu hostname, môi trường, loại xác thực và deployment vừa phát hành. HTTP 429 yêu cầu chờ tối đa 15 phút.

### Xác minh mật khẩu và phiên

CLI và trình duyệt dùng PBKDF2-HMAC-SHA-256 với 600.000 vòng, salt ngẫu nhiên 128 bit, đầu ra 256 bit. Trang đăng nhập nhận salt công khai. Trình duyệt gửi đầu ra PBKDF2 qua HTTPS. Giá trị này có thể dùng để đăng nhập nên phải giữ kín như mật khẩu. Worker kiểm tra Origin, giới hạn kích thước, giữ chỗ thử trong D1 rồi so sánh digest SHA-256 có tiền tố ngữ cảnh của đầu ra với verifier trong Secret. Verifier lưu trữ không dùng trực tiếp để đăng nhập. Cách này giữ nguyên work factor khi chạy trên Workers có hạn mức CPU. Không cần khóa ký phiên. [Khuyến nghị lưu mật khẩu của OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

Trong một cửa sổ 15 phút, D1 cho tối đa 5 lượt thử/IP và 15 lượt thử tổng cho tài khoản, kể cả lượt thành công. Lượt bị từ chối không kéo dài cửa sổ. Token cookie riêng `__Host-flappy-admin` có 256 bit ngẫu nhiên, chỉ gửi qua HTTPS, HttpOnly và SameSite=Strict. D1 lưu digest token, danh tính và phiên bản verifier. Phiên hết hạn tuyệt đối sau 8 giờ hoặc sau 30 phút tính từ hoạt động đã ghi nhận gần nhất. Worker ghi nhận tối đa một lần mỗi phút nên phiên có thể kết thúc sớm hơn dưới một phút. Mỗi lượt thử dọn tối đa 16 bộ đếm cũ. Đăng nhập thành công dọn các phiên quá hạn.

### Đổi mật khẩu, thu hồi và khóa khẩn cấp

- Trong Dashboard, chọn **Đăng xuất** để thu hồi phiên hiện tại hoặc **Đăng xuất mọi thiết bị** để thu hồi tất cả phiên của tài khoản. Audit log của các thao tác dữ liệu dùng danh tính `password:<tên đăng nhập>`.
- Khi đổi hoặc quên mật khẩu, tạo mật khẩu mới bằng trình quản lý mật khẩu, chạy lại CLI, thay Secret trong đúng môi trường rồi redeploy. Worker so phiên bản verifier ở mỗi request nên cookie cũ mất hiệu lực ngay trên deployment mới. Luôn tạo verifier mới kể cả khi quay lại mật khẩu từng dùng.
- Để khóa, đặt `ADMIN_AUTH_MODE` thành `disabled` rồi redeploy. Để hủy hẳn các phiên khi đang khóa, trong D1 Console của đúng môi trường chạy `DELETE FROM admin_sessions`. Trước khi mở lại hãy tạo verifier mới. Khi rollback, một deployment cũ có thể có bindings cũ. Kiểm tra lại chế độ khóa trên alias sau khi chuyển.

### Triển khai và rollback

Chạy kiểm thử, xác nhận D1 Preview tên `flappy-bird-preview`, ID `061d087a-1043-43da-9a97-3e764ba98e91`. Trong terminal đã xác thực Wrangler, chạy:

```powershell
npm.cmd test
npm.cmd run test:browser
npx.cmd wrangler@4 d1 migrations list flappy-bird-preview --remote --env preview
npx.cmd wrangler@4 d1 migrations apply flappy-bird-preview --remote --env preview
node scripts/build-online.mjs
npx.cmd wrangler@4 pages deploy web-build --project-name flappy-bird --branch leaderboard-preview
```

Migration 0004 chỉ tạo bảng và index cho phiên Admin và giới hạn đăng nhập. Kiểm tra alias trong cửa sổ riêng tư, xác nhận API dữ liệu trả 401 khi chưa đăng nhập (403 nếu thiếu cấu hình), rồi thử đăng nhập, tải tổng quan và đăng xuất sau khi đặt Secret.

**Production chỉ sau khi chủ dự án phê duyệt.** D1 `flappy-bird-production` ID `d5bfab2e-894b-47c2-924b-ef8097da14c4` đã áp dụng đến 0006. Nếu thay cấu hình được duyệt, dùng môi trường **Production**, hostname chính xác và verifier riêng. Tên miền công khai trả HTTP 403 cho tài nguyên Admin trong hậu kiểm v1.3.1. Phiên đăng nhập thực tế cần được kiểm tra tại hostname đã cấu hình. [Trạng thái phát hành](PROJECT-STATUS.md)

Để rollback Preview, deploy lại mã của bản đã kiểm chứng lên `leaderboard-preview`. Với Production đã được duyệt, dùng Rollback ở Pages Deployments hoặc deploy lại bản đã kiểm chứng lên `main`. Giữ migration 0004 và dữ liệu người chơi. Thu hồi phiên trước khi chuyển, kiểm tra 403 hoặc yêu cầu Access của phiên bản cũ rồi kiểm tra lại API quản trị bằng cửa sổ riêng tư.

## Chuyển sang Cloudflare Access

1. Chọn hostname quản trị dự kiến thuộc môi trường Pages. Cấu hình ứng dụng Access self-hosted bảo vệ cả đường dẫn `/admin` và `/admin/*`, cùng `/api/admin` và `/api/admin/*`. Đặt chính sách Allow cho các email quản trị. Dùng cùng Application Audience cho tất cả đường dẫn quản trị trong môi trường đó.
2. Trong cấu hình server của deployment Preview hoặc Production, đặt các biến tương ứng:

   | Biến | Giá trị |
   |---|---|
   | `ADMIN_AUTH_MODE` | `access` |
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
