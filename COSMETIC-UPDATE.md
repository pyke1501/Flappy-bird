# Flappy Bird v1.3.0 — World of Cosmetics

Tài liệu này ghi lại đợt Preview đầu của Shop. Bản chính thức v1.3.1 dùng cùng ID vật phẩm, giá và migration 0006, cùng bộ đồ họa mới. [Trạng thái Production](PROJECT-STATUS.md) · [Art Overhaul](ART-OVERHAUL.md)

Kho Skin có hai lối vào **Skin thành tích** và **Cửa hàng**. Người chơi có thể lọc, xem trước, xác nhận giá, mua phần còn thiếu trong bộ, xem lịch sử và trang bị. Bốn slot cosmetic chỉ ảnh hưởng renderer. Preview hiển thị cảnh riêng và hoạt động khi chưa bắt đầu lượt chơi.

Catalog gồm 40 vật phẩm ở 10 bộ. [Danh mục và giá](SHOP-CATALOG.md) · [Kiến trúc giao dịch và API](SHOP-ARCHITECTURE.md) · [Art direction](ART-DIRECTION.md) · [Nguồn tài nguyên](ASSET-LICENSES.md)

## Ảnh nghiệm thu

- [Contact sheet 40 món](artifacts/world-of-cosmetics/contact-sheet.png)
- [Vietnam](artifacts/world-of-cosmetics/preview-vietnam.png), [Sakura](artifacts/world-of-cosmetics/preview-sakura.png), [Nordic](artifacts/world-of-cosmetics/preview-nordic.png), [Egypt](artifacts/world-of-cosmetics/preview-egypt.png), [Tropical](artifacts/world-of-cosmetics/preview-tropical.png)
- [Cyber](artifacts/world-of-cosmetics/preview-cyber.png), [Inferno](artifacts/world-of-cosmetics/preview-inferno.png), [Atlantis](artifacts/world-of-cosmetics/preview-atlantis.png), [Galaxy](artifacts/world-of-cosmetics/preview-galaxy.png), [Celestial](artifacts/world-of-cosmetics/preview-celestial.png)
- [Welcome](artifacts/world-of-cosmetics/welcome.png), [Shop](artifacts/world-of-cosmetics/shop-390x844.png), [bộ lọc](artifacts/world-of-cosmetics/shop-filters.png), [xem trước](artifacts/world-of-cosmetics/live-preview.png), [thiếu xu](artifacts/world-of-cosmetics/insufficient-coins.png), [mua thành công](artifacts/world-of-cosmetics/purchase-success.png), [kho](artifacts/world-of-cosmetics/inventory.png), [trang bị](artifacts/world-of-cosmetics/equipped.png), [Admin](artifacts/world-of-cosmetics/admin-shop.png)
- [Gameplay Vietnam](artifacts/world-of-cosmetics/gameplay-vietnam.png), [Sakura](artifacts/world-of-cosmetics/gameplay-sakura.png), [Nordic](artifacts/world-of-cosmetics/gameplay-nordic.png), [Egypt](artifacts/world-of-cosmetics/gameplay-egypt.png), [Tropical](artifacts/world-of-cosmetics/gameplay-tropical.png), [Cyber](artifacts/world-of-cosmetics/gameplay-cyber.png), [Inferno](artifacts/world-of-cosmetics/gameplay-inferno.png), [Atlantis](artifacts/world-of-cosmetics/gameplay-atlantis.png), [Galaxy](artifacts/world-of-cosmetics/gameplay-galaxy.png), [Celestial](artifacts/world-of-cosmetics/gameplay-celestial.png)

## Kiểm thử và build

- Node 38/38 đạt. Các ca Shop bao gồm kiểm tra catalog, giá, thiếu xu, purchase đụng nhau, retry, quyền trang bị, rollback và thu hồi khi đã tiêu xu.
- Chrome local và Chrome trên HTTPS Preview với API fixture đạt cho 9 bố cục, cả 10 bộ, lọc, mua, lịch sử và trang bị. Chrome local chạy các hồi quy Welcome, Highscore, Economy, replay, Admin, Recovery, đồng bộ và audio.
- Miniflare áp 0001–0006 vào D1 fixture, phục vụ build Pages và xác minh replay, các kỳ xếp hạng, hồ sơ, sync và settlement. Gói Windows v1.3.0 có đủ renderer, giao diện Shop và tài nguyên game trong `app.asar`.
- Web build có 18 file, tổng 313.566 byte chưa nén. Benchmark trên Chrome headless đo 250 lần dựng cảnh 288 × 512 với cả 10 bộ, p95 1,00 ms. Phép đo chỉ tính renderer tham chiếu, không đo FPS khi chơi hoặc trên thiết bị vật lý.

## Triển khai

Preview `3483825d-8b94-43a3-afd3-9ac8d67082fe` ở nhánh `leaderboard-preview`. Đã áp `0006_cosmetics.sql` cho riêng D1 Preview. Sau migration và trước giao dịch QA, Preview có 40 vật phẩm, 10 bộ và không có số xu đã tiêu. Production vẫn được Cloudflare ghi nhận ở deployment `36ae4620-f777-4131-88c5-292e7e1a9311`. [Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/) · [Deployment v1.3.0](https://3483825d.flappy-bird-bfw.pages.dev/)

Hai thiết bị khôi phục cùng danh tính QA trên Preview. Một lượt 25 điểm đã xác minh cấp 150 xu và 55 XP. Hai yêu cầu mua cạnh tranh chỉ commit một giao dịch Tre Việt 90 xu. Retry trả cùng biên nhận, trang bị đồng bộ và XP vẫn là 55. Đối soát cuối trả 1 purchase, 1 quyền sở hữu, 90 xu đã tiêu và 0 sai lệch giữa ví, XP và purchase ledger. Danh tính và giao dịch QA còn trong Preview. D1 Production vẫn dừng ở migration 0005.

### Giới hạn

- Admin Shop được nghiệm thu bằng phiên fixture cục bộ. Chưa đăng nhập bằng tài khoản Admin thật trên Preview.
- Chưa kiểm thử Safari, Firefox, thiết bị di động thật hoặc FPS gameplay trên phần cứng thật. Smoke Electron kiểm tra gói Windows và luồng offline. Một bản Electron mới mở không có danh tính server hoặc danh mục cache, nên phần mua vẫn cần phiên web online.
- Bản Preview dựa trên cây làm việc v1.3.0 từ commit `34cdf0c`. Chưa tạo commit phát hành mới.
