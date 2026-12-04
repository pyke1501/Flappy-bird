# World of Cosmetics · Nghiệm thu mỹ thuật v1.3.1

Production đã phát hành bộ đồ họa này ngày 04/12/2026 từ commit `a11f38d`. [Mở game](https://flappy-bird-bfw.pages.dev/) · [Kiểm tra phát hành](PROJECT-STATUS.md)

Chủ dự án chọn Chim Lạc B **Cánh khắc nổi** làm mẫu chuẩn. Bản cuối tinh giản chân, đuôi và gốc cánh ở cả sáu tư thế, giữ mỏ dài, cổ cong, đuôi ngang và một nét gỉ đồng. Hai cánh sen đầu rõ hơn trên trời hồng. Bó tre và tranh Hạ Long dùng lại từ bản duyệt. [Bảng concept A/B/C](art-review/v1.3.1/ART-REVIEW-VIETNAM.png) · [Gameplay sau tinh chỉnh](art-review/v1.3.1/final/gameplay-vietnam.png)

Đợt này hoàn thiện 40 vật phẩm trên 40 ID đã phát hành. Chín bộ tiếp theo có mỗi bộ bốn tư thế chim, cột lắp từ thân và hai đầu, tranh nền riêng và họa tiết chuyển động. Mở bảng ở kích thước gốc để đối chiếu từng ô cùng tên. [Trước và sau](art-review/v1.3.1/final/40-items-before-after.png) · [Các tư thế vỗ cánh](art-review/v1.3.1/final/animation-frames.png) · [Bảng ẩn tên để đánh giá độc lập](art-review/v1.3.1/final/blind-40.png)

| Bộ | Dấu hiệu nhận diện khi bay | Ảnh chụp trong game |
|---|---|---|
| Vietnam Heritage | Chim đồng và vệt sen trên nền sương hồng, bó tre có mặt cắt ở mép khe | [Hạ Long](art-review/v1.3.1/final/gameplay-vietnam.png) |
| Sakura Dreams | Hạc trắng chỏm đỏ bay qua xà torii, cánh hoa nhỏ trước núi Phú Sĩ | [Sakura](art-review/v1.3.1/final/gameplay-sakura.png) |
| Nordic Aurora | Cú tuyết cánh rộng, trụ băng với tinh thể sáng dưới cực quang | [Nordic](art-review/v1.3.1/final/gameplay-nordic.png) |
| Egyptian Gold | Chim ưng cổ lam, trụ sa thạch khắc nổi và bụi vàng | [Egypt](art-review/v1.3.1/final/gameplay-egypt.png) |
| Tropical Paradise | Mỏ toucan cam nổi trên trời biển, trụ phủ lá và bong bóng | [Tropical](art-review/v1.3.1/final/gameplay-tropical.png) |
| Cyber Tokyo | Chim máy viền cyan, cột sáng theo tầng trước phố đêm, vệt điểm ảnh | [Cyber](art-review/v1.3.1/final/gameplay-cyber.png) |
| Inferno Kingdom | Phượng đuôi lửa, trụ đá nứt và tàn lửa trên nền núi lửa | [Inferno](art-review/v1.3.1/final/gameplay-inferno.png) |
| Lost Atlantis | Rồng biển dạng lá, trụ san hô và vòng nước giữa thành chìm | [Atlantis](art-review/v1.3.1/final/gameplay-atlantis.png) |
| Galaxy Expedition | Cánh sao viền sáng, cổng quỹ đạo và bụi sao trước tinh vân | [Galaxy](art-review/v1.3.1/final/gameplay-galaxy.png) |
| Celestial Dragon | Rồng ngọc thân uốn, trụ rồng vàng và cụm mây trước đảo nổi | [Celestial](art-review/v1.3.1/final/gameplay-celestial.png) |

## Kiểm tra bản cuối

Đã đối chiếu ảnh của đủ mười bộ ở kích thước gameplay, tăng độ tách lớp cho các cảnh tối và chỉnh đầu cột sát mép va chạm. Bảng Shop dùng hình lấy từ tài nguyên thật, hiển thị độ hiếm và tiến độ sở hữu. Đã kiểm tra cuộn tab, bộ lọc, xem trước và nút mua trong khung game. Đây là tự đánh giá hình ảnh. Chưa có kết quả nhận diện từ người chơi độc lập hay thử trên điện thoại vật lý. [10 lượt chơi](art-review/v1.3.1/final/10-worlds-gameplay.jpg) · [Shop desktop](art-review/v1.3.1/final/shop-desktop.png) · [Shop mobile](art-review/v1.3.1/final/shop-mobile.png) · [Xem trước vật phẩm](art-review/v1.3.1/final/shop-live-preview.png)

- Node 24 đạt 38/38. Chromium đạt luồng Shop ở chín kích thước, cùng kiểm thử Welcome, âm thanh, offline, replay, Highscore và Economy. Với 250 khung preview 288 × 512, thời gian vẽ p95 đo được là 0,50 ms trên máy kiểm thử.
- Electron Windows đã đóng gói và giải mã bốn ảnh qua đường dẫn cục bộ. Đã thử chuyển động chim và vệt trên mười bộ, chế độ giảm chuyển động và phương án vẽ dự phòng cho đủ 40 slot khi chặn ảnh.
- Cùng seed 1234 và chuỗi flap cho Classic, từng bộ đầy đủ và một bộ phối đều chạm đất ở tick 489. Điểm client và replay verifier cùng bằng 4.
- Danh mục, giá, quyền sở hữu và 30 skin thành tích dùng các ID cũ. Tài nguyên mới thuộc lớp hiển thị. [Nguồn và danh sách asset](ASSET-LICENSES.md) · [Tư liệu theo bộ](ART-REFERENCES.md)

## Hồ sơ bản mẫu Vietnam Heritage trước khi chốt hướng

## Ba hướng Chim Lạc

![Ba concept và bóng đen](art-review/v1.3.1/chim-lac-concepts.png)

- **A · Lướt ngang.** Dáng thấp và kéo dài, gần nhịp lặp của vành chim. Khi thu nhỏ, cánh dễ nhập với đuôi.
- **B · Cánh khắc nổi.** Cổ cong tạo khoảng hở trước cánh xòe. Đuôi kéo ngang và cánh nâng tạo hai hướng rõ khi nhìn nghiêng. Đã dựng sprite, vẽ mắt vòng ở độ phân giải thật và đưa mẫu này vào game.
- **C · Nghiêng cánh.** Hai cánh mở chéo nhau, tạo dáng lượn dễ nhận. Mép lông dưới cách xa tâm thân hơn nên khó ước lượng khoảng cách với cột.

[GIF chuyển động sáu khung](art-review/v1.3.1/chim-lac-flight.gif) · [Moodboard 10 bộ](art-review/v1.3.1/moodboard.jpg) · [Tư liệu bảo tàng và cảnh quan](ART-REFERENCES.md)

## Bốn vật phẩm trong bản chơi

![Bốn tài nguyên dùng trong game](art-review/v1.3.1/vietnam-contact.png)

| Vật phẩm và ID | Tạo hình và chuyển động |
|---|---|
| Chim Lạc · `vietnam-bird` | Sáu ô 96 × 96, thân cố định quanh vai, cánh nâng và khép, đuôi lướt sau thân. Mỏ, mắt và viền được chỉnh khi thu nhỏ. |
| Tre Việt · `vietnam-pipe` | Ba thân tre có mắt lệch cao độ. Hoa văn trên thân là lá nhọn và đốt nổi. Mặt cắt vàng nhạt hướng vào khe trên và dưới. Thân lặp bên trong bề rộng cột Classic. |
| Vịnh Hạ Long · `vietnam-background` | Tranh 288 × 432, phân lớp bằng sắc độ. Mây bình minh, tháp đá có chân khoét, đảo xa mờ, thuyền buồm nhỏ và ánh phản chiếu. Sáu gợn sáng chuyển động nhẹ trên nước. |
| Vệt Sen · `vietnam-trail` | Bốn cánh sen có đầu nhọn, nếp gấp và viền mận. Khi xoay, mỗi cánh rộng 6–10 px và cao 10 px. Hai chấm màu đồng nhạt tan dần. |

Hai PNG game dùng tổng cộng 89.276 byte. Game và Kho Skin dùng chung atlas, tranh nền và renderer. Nếu tải ảnh thất bại, từng slot có thể vẽ bằng phiên bản Canvas cũ. [Nguồn và danh sách asset](ASSET-LICENSES.md)

## Visual QA

![Gameplay ở hai phiên bản](art-review/v1.3.1/gameplay-comparison.jpg)

Đã mở contact sheet v1.3.0 và bảng tổng hợp từ cả 10 ảnh gameplay gốc. Miệng cột và thân chim của nhiều bộ có chung đường bao. Ở bản Việt Nam đầu tiên, vách đá sát mép trái khiến chim đồng hòa vào tán cây. Sau khi chuyển vách gần về bên phải, thu nhỏ thuyền và làm sáng đường bay, có thể theo dõi mỏ và cánh khi chim qua cả bầu trời và chân núi. Đã mở lại ảnh chụp từ lượt chơi thật ở viewport 390 × 844 và so các tư thế vỗ cánh.

Ở kích thước game, bó tre và mỏ dài còn đọc được. Họa tiết tam giác trên cánh dễ xem nhất ở contact sheet. Vệt sen khá mảnh trên nền hồng khi gần tan. Nhìn riêng một cánh hoa ở kích thước này vẫn khó xác định đó là hoa sen. Đây là tự đánh giá của người thực hiện. Bảng ẩn tên dành cho người duyệt độc lập.

[Ảnh gameplay nguyên khung](art-review/v1.3.1/gameplay-vietnam.png) · [So sánh bốn thumbnail trước–sau](art-review/v1.3.1/item-comparison.png) · [Bảng nhận diện ẩn tên](art-review/v1.3.1/vietnam-blind.png)

## Kiểm tra cục bộ

- Node đạt **38/38**, gồm catalog, mua cạnh tranh, retry, quyền sở hữu, trang bị, ledger và xác minh replay.
- Chrome headless đạt luồng Shop, 9 viewport, mua, trang bị và chuyển giữa 10 bộ, cùng các ca Welcome, âm thanh, Highscore, Economy, khôi phục danh tính và offline. Chrome sử dụng database fixture cục bộ. Trên bản cuối, 250 lần vẽ live preview 288 × 512 có p95 **1,10 ms**. Phép đo chỉ tính renderer tham chiếu.
- Electron chạy từ source bằng hồ sơ tạm. Cả hai PNG giải mã thành công qua file cục bộ. Đã so hai thời điểm vẽ cánh và vệt sen, bật reduced motion và chặn cả hai PNG để kiểm tra từng slot vẫn có hình. Khi reduced motion bật, chim giữ dáng đầu và hiệu ứng bay dừng.
- Seed 1234 với cùng chuỗi flap, lần lượt vẽ mặc định, đủ bộ Việt Nam và phối chim/vệt Việt Nam với cột Sakura, nền Galaxy. Cả ba lần đạt **4 điểm**, chạm đất ở tick **489**, máy xác minh cũng trả **4**.
- Dùng các ID hiện có. Phần thử đồ họa chỉ đọc trạng thái trang bị. Prototype không có thao tác cloud hay migration. Chưa kiểm tra trên điện thoại vật lý, chưa đóng gói bản phát hành v1.3.1.

