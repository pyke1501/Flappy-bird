# Trạng thái Flappy Bird

Ngày 04/12/2026. Nền tảng trước Shop là v1.2.4 trên `feature/economy-v1.2` tại `34cdf0c`. Bản Production được ghi nhận lúc audit là deployment `36ae4620-f777-4131-88c5-292e7e1a9311`.

v1.3.0 thêm World of Cosmetics với 40 vật phẩm, mua lẻ/mua bộ, inventory, trang bị, preview và Admin Shop. Migration mới là `0006_cosmetics.sql`.

v1.3.1 đã hoàn thiện đồ họa của 40 vật phẩm. Vietnam Heritage dùng Chim Lạc B “Cánh khắc nổi” đã duyệt. Node đạt 38/38, Shop qua chín kích thước Chromium và đã kiểm tra Electron Windows đóng gói. Hai đợt thêm vật phẩm ở v1.3.2 và v1.3.3, Quest ở v1.4. [Ảnh và báo cáo duyệt](ART-OVERHAUL.md) · [Roadmap](ROADMAP.md)

Mốc khôi phục Preview ngay trước v1.3.1 là `3483825d-8b94-43a3-afd3-9ac8d67082fe` với D1 migration 0001–0006. Bản v1.3.1 dùng cùng schema. [Báo cáo v1.3.0](COSMETIC-UPDATE.md)

## Preview v1.3.1 đã phát hành

Ngày 04/12/2026, Pages xác nhận deployment `0ca073f4-8603-4e41-9b9a-37b9572dcc0c` trên nhánh `leaderboard-preview`. Bản build lấy từ commit `a11f38d85953c47f5c443cc74b6148d80043e8c7`, tag Git cục bộ `preview-v1.3.1-art`. Đã đối chiếu SHA-256 của trang chính, mã Shop, renderer và bốn ảnh game trên cả hai URL. [Mở Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/) · [Deployment cố định](https://0ca073f4.flappy-bird-bfw.pages.dev/)

- Build từ tag đạt 38/38 bài Node và toàn bộ bộ kiểm thử Chromium. Pages/Miniflare với D1 fixture đã xác minh một lượt chơi, ba bảng điểm, hồ sơ, đồng bộ và chặn Admin.
- Trên Preview, Chromium đã chạy Shop ở chín kích thước với API giao dịch chuyển sang fixture. HTTPS thực trả bảng điểm, trang đăng nhập Admin và HTTP 401 cho tài nguyên Admin, Shop và Economy cần phiên.
- Truy vấn tổng hợp D1 Preview trả 40 vật phẩm, 10 bộ, sáu migration và 0 sai lệch trong kiểm tra ví, ledger và nguồn giao dịch. Bản rollback dùng cùng schema. Bookmark D1 Preview trước phát hành là `00000027-00000000-00005137-14c074469c094ede30cdb8ec830d85b4`.
- Sau phát hành, Cloudflare vẫn ghi nhận Production tại deployment `36ae4620-f777-4131-88c5-292e7e1a9311` trên `main`.

## Production v1.3.1 đã phát hành

Ngày 04/12/2026, Cloudflare Pages phát hành deployment `87ddc047-29d1-4c4a-b9a9-133e82d24d3f` trên nhánh `main`. Bản build lấy từ tag cục bộ `v1.3.1` tại commit `a11f38d85953c47f5c443cc74b6148d80043e8c7`. D1 `flappy-bird-production` đã áp dụng `0006_cosmetics.sql` trước deploy. [Production](https://flappy-bird-bfw.pages.dev/) · [Deployment cố định](https://87ddc047.flappy-bird-bfw.pages.dev/)

- Đã xác minh bản sao lưu D1 595.207 byte và khôi phục thử trong bộ nhớ. Bookmark trước migration là `0000005b-00000000-00005137-c8e7b729cf854009d56a335d9373b2b1`. Bản v1.2.4 đã qua smoke test Pages trên fixture schema 0006.
- Trước và sau migration đều ghi nhận 50 người chơi, 531 bản ghi điểm, 12.230 xu, 16.775 XP và 20 Legacy Grant. Catalog có đúng 40 vật phẩm trong 10 bộ, cùng giá và ID với Preview. Production có 0 giao dịch mua, 0 vật phẩm được cấp và 0 sai lệch trong đối soát sau migration.
- Node đạt 38/38, Chromium và Pages smoke test đạt. Preview đã kiểm thử giao dịch thật qua HTTPS với hồ sơ QA, gồm mua lẻ, mua trọn bộ, mua phần còn thiếu, hai thiết bị gửi đồng thời, retry, giữ nguyên XP, inventory, trang bị và khôi phục. Hồ sơ QA đã tiêu 2.913 xu kiếm từ lượt chơi xác minh.
- SHA-256 của cả 20 tài nguyên công khai khớp bản build trên URL chính và URL deployment. Highscore ngày, tuần và mọi thời đại trả HTTP 200. Shop và Economy từ chối khách ẩn danh với HTTP 401. Đường dẫn Admin trên tên miền công khai trả HTTP 403 như trước phát hành. Kiểm thử phiên Admin đã xác thực chạy trên fixture cục bộ.
- Hồ sơ QA Production kiếm 345 xu và 105 XP từ lượt chơi được xác minh, sau đó mua Tre Việt 90 xu và Bubble Trail 150 xu qua HTTPS. Hai thiết bị cùng xác nhận đơn Tre Việt nhận cùng biên nhận. Đã kiểm tra thiếu xu, retry, mua trùng, khôi phục danh tính, lịch sử, trang bị và tháo trang bị đồng bộ. XP giữ nguyên khi mua. Chromium đã mở Welcome, Hồ sơ, Highscore, Kho Skin, Live Preview và xác minh một lượt chơi với vật phẩm đã trang bị trên Production. Kiểm tra bố cục tại desktop, mobile giả lập và ngang. Ba tệp MP3 từ Production giải mã và phát đúng sự kiện trong bài kiểm thử âm thanh dùng fixture API.
- Sau QA, Production ghi nhận 51 người chơi, 533 bản ghi điểm, 12.335 xu và 16.880 XP. Chênh lệch so với mốc sau migration được giải thích bởi một hồ sơ QA, hai lượt được xác minh, 345 xu kiếm được và 240 xu chi. Đối soát trả 2 giao dịch mua, 2 vật phẩm sở hữu, 240 xu đã tiêu và 0 sai lệch về ví, ledger, biên nhận, inventory, giao dịch trùng và số dư âm. Số Legacy Grant vẫn là 20.
- Mốc rollback ứng dụng là deployment v1.2.4 `36ae4620-f777-4131-88c5-292e7e1a9311`. Rollback Pages giữ schema 0006 và lịch sử giao dịch trong D1.
