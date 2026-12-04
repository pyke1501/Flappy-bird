# World of Cosmetics v1.3.0

## Nền tảng đã kiểm tra ngày 04/12/2026

Checkout `feature/economy-v1.2` ở `34cdf0c` (v1.2.4). GitHub chỉ có `main` tại `5814ca5` và nhánh feature tại `67f8423`. Hai commit mới nhất đã có ở checkout này. Preview `2a2f36f3-b0cf-4e94-b842-633cfad0969e` và Production `36ae4620-f777-4131-88c5-292e7e1a9311` đều trả màn hình Welcome với dòng Glory for HBA. Production ghi nguồn `34cdf0c`, Preview ghi nguồn `1a422f2` theo metadata Direct Upload.

Source và lịch sử migration của hai D1 đều dừng ở `0005_economy.sql`. Chưa tìm thấy nhánh Quest, migration 0006 hoặc tài liệu nghiệm thu v1.3. Node 33/33 và Chrome regression v1.2.4 đạt. PROJECT-STATUS.md, ROADMAP.md và HANDOVER.md chưa có trong checkout.

Chủ dự án đã duyệt triển khai Shop trực tiếp trên v1.2.4 bằng `0006_cosmetics.sql`. Quest chuyển sang v1.4 và dùng migration tiếp theo còn khả dụng. [Roadmap](ROADMAP.md)

## Dữ liệu và giao dịch

| Thành phần | Trách nhiệm |
|---|---|
| `shop_catalog_versions`, `cosmetic_items`, `cosmetic_collections`, `collection_items` | Danh mục có version. D1 là nguồn giá, trạng thái bán và thành viên bộ. Phiên bản phát hành quản lý từ source. |
| `shop_purchases` và dòng chi tiết | Lưu giá chốt, số dư trước/sau, version, ID giao dịch, thời gian và danh sách vật phẩm nhận. Unique theo Player ID và idempotency key. |
| `player_inventory`, `player_equipment` | Một quyền sở hữu mỗi người và vật phẩm. Trang bị theo slot chim, cột, bầu trời, hiệu ứng với revision và kiểm tra sở hữu tại server. |
| Ledger và ví hiện có | Thêm `SHOP_PURCHASE` và `COLLECTION_PURCHASE` với delta xu âm và XP bằng 0. `lifetimeSpent` khớp tổng chi đã ghi. |

`economy_post` hiện cộng delta của giao dịch không có operation vào `earned`. Migration bổ sung cần chuyển các giao dịch mua sang biến động `spent` riêng, giữ nguyên cách ghi thưởng và đối ứng. Đối soát đồng thời hai công thức `balance = SUM(coins)` và `balance = earned − revoked − spent`. Cập nhật API, ví, bộ lọc giao dịch, báo cáo Admin và truy vấn audit theo cùng nghĩa. Không sửa lịch sử ledger hoặc file 0001–0005.

Khi commit, D1 xác nhận danh tính, trạng thái mua, version, giá, tập vật phẩm còn thiếu và số dư. Purchase, dòng chi tiết, debit ledger và cấp quyền sở hữu commit cùng một giao dịch. Ràng buộc unique kết hợp kiểm tra số dư trong câu ghi và lỗi trigger để rollback toàn bộ. Một khóa retry chỉ được dùng lại với cùng nội dung. Trạng thái đã commit có thể tra lại theo khóa của chính người chơi. [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

Nếu dự kiến thu hồi làm ví âm, Admin hiển thị xung đột và dừng thao tác ngay tại bước ghi. Giữ quyền sở hữu và lịch sử giúp Admin đối chiếu. Những phụ thuộc Quest đã có sau khi chốt nền tảng cần được đưa vào kiểm tra theo cùng quy tắc.

## API và giao diện đề xuất

- `GET /api/shop/catalog`, `GET /api/shop/me` và `GET /api/shop/purchases` phục vụ danh mục, inventory, trang bị và lịch sử có phân trang. Dữ liệu riêng lấy danh tính từ cookie hiện có.
- `POST /api/shop/quote` trả giá, phần còn thiếu và số dư dự kiến. `POST /api/shop/purchases` xác nhận quote và trả kết quả chính thức. Giá hoặc phần còn thiếu thay đổi thì gửi lại quote để người chơi xác nhận.
- `GET /api/shop/purchases/:key` tra retry. `PUT /api/shop/equipment` thay một slot hoặc cả bộ trong một lần cập nhật revision. Các API ghi bắt buộc Origin cùng nguồn.
- Giữ Kho Skin làm điểm vào. Bảy tab gồm Nổi bật, Chim, Cột, Bầu trời, Hiệu ứng, Bộ sưu tập và Kho của tôi. Tiến trình và cách trang bị 30 skin thành tích tiếp tục dùng Foundation. Preview xoay vòng khung hình và phối vật phẩm trong renderer riêng, tách khỏi session và replay.
- Cache inventory/trang bị từ server theo đúng chủ hồ sơ để hiển thị và dùng cosmetic đã tải khi offline. Mua cần kết quả commit. Khi online hoặc đổi danh tính, tải lại snapshot có revision và giới hạn cache theo chủ.
- Admin Shop dùng cổng xác thực hiện có. Màn hình chỉ đọc trong v1.3.0 gồm doanh số, giá, trạng thái, vật phẩm phổ biến, nhật ký giao dịch theo bộ lọc, inventory và đối soát. Lượt truy vấn tốn nhiều hàng cần phân trang và index để giữ mức sử dụng D1 trong ngân sách. [Giới hạn D1](https://developers.cloudflare.com/d1/platform/limits/)

## Các mốc nghiệm thu

1. Chốt nền tảng v1.2.4, phương án migration, bảng giá và hai bộ thử nghiệm đồ họa.
2. Hoàn thiện purchase và đối soát trước khi kết nối giao diện. Chạy đủ xu, thiếu xu, concurrency, retry sau timeout, giá đổi, ngừng bán, mua lẻ đụng bundle, rollback lỗi SQL và thu hồi không đủ số dư trên SQLite và Miniflare.
3. Hoàn thiện catalog, 40 vật phẩm, inventory, Admin và trình xem trước. Kiểm tra xuất phát từ skin cũ, phục hồi danh tính, offline, phân quyền theo chủ sở hữu và regression gameplay. Kiểm tra ảnh 9 bố cục và 10 bộ trên replay mẫu.
4. Sau nghiệm thu local, xác nhận binding Preview và mốc phục hồi, áp migration lên Preview rồi xác nhận số dư, inventory, ledger, retry và concurrency bằng hồ sơ thử được phép. Đối chiếu deployment Production trước và sau.
