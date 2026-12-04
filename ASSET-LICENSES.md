# Tài nguyên World of Cosmetics v1.3.0

Toàn bộ 40 thiết kế v1.3.0 được dựng riêng trong `cosmetic-art.js` bằng hình học Canvas, bảng màu và keyframe lập trình. Thumbnail, contact sheet và ảnh phối bộ do cùng renderer tạo. Ảnh gameplay được chụp từ bản test cục bộ. Không có file tài nguyên đồ họa bên ngoài trong đợt này.

Các địa danh và họa tiết văn hóa là nguồn cảm hứng. Thiết kế không dùng ảnh tư liệu, sprite thương mại hay logo của bên thứ ba. Giấy phép hoặc quyền phân phối của tài nguyên kế thừa nằm ngoài phạm vi tài liệu này.

## Tài nguyên phát hành v1.3.1

- `assets/images/world-sprites.png` ghép chim, trụ và hiệu ứng của chín bộ. Chim và trụ bắt nguồn từ tranh tạo riêng bằng OpenAI ImageGen, được tách nền, căn tư thế, chỉnh viền và thu nhỏ. Họa tiết trail được vẽ riêng cho dự án.
- `assets/images/world-scenes.webp` chứa chín tranh nền tạo riêng bằng OpenAI ImageGen, mỗi cảnh 288 × 432 px, đóng gói WebP lossless. Game và Shop dùng chung bản vẽ.
- `assets/images/vietnam-heritage.png` dùng mẫu B đã duyệt và sáu tư thế hoàn thiện. Nguồn gốc các thành phần Việt Nam ghi ở bảng dưới. Bộ ảnh nghiệm thu cuối trong `art-review/v1.3.1/final/` lấy từ renderer và lượt chơi của dự án.

### Nguồn gốc bản mẫu Việt Nam

| Tệp | Nguồn và chỉnh sửa | Nơi sử dụng |
|---|---|---|
| `assets/images/vietnam-heritage.png` | Ba concept chim và mẫu tre tạo riêng bằng OpenAI ImageGen. Chọn chim B, tách cánh, dựng sáu tư thế, vẽ lại mắt và sống mỏ ở độ phân giải sprite. Thân tre được căn biên và ghép đoạn lặp. Cánh sen được vẽ bằng pixel trong dự án. | Atlas PNG trong game và Kho Skin |
| `assets/images/ha-long.png` | Tranh vịnh tạo riêng bằng OpenAI ImageGen qua hai bố cục. Bản chọn chuyển vách đá về phải, thu nhỏ thuyền và rút bảng màu ở 288 × 432. | Nền game, live preview và thumbnail |
| `art-review/v1.3.1/moodboard.jpg` và `chim-lac-concepts.png` cùng thư mục | Nghiên cứu màu và ba dáng chim tạo riêng bằng OpenAI ImageGen. Bảng concept bổ sung bóng đen từ kênh alpha của từng dáng. | Tài liệu duyệt |
| Các bảng đối chiếu, GIF và ảnh gameplay trong `art-review/v1.3.1/` | Tổng hợp từ tài nguyên của dự án và ảnh chụp bản chạy cục bộ. | Tài liệu duyệt |

Ảnh bảo tàng, ảnh di sản và ảnh động vật được xem qua các trang nguồn. Các tệp trên dùng tranh tạo cho dự án và pixel vẽ riêng. Không mua hoặc phân phối lại ảnh của các tổ chức cung cấp tư liệu. [Danh mục nguồn và vai trò của từng hình ảnh](ART-REFERENCES.md)

### Hình tư liệu trong ART-REVIEW-VIETNAM.png

Bảng duyệt sử dụng ba tư liệu từ Wikimedia Commons. Các tệp này chỉ xuất hiện trong bảng nghiệm thu.

- Lưu Ly, phác thảo chim trên trống Hoàng Hạ. Tác giả đưa vào phạm vi công cộng. Bảng duyệt đổi màu nét, nền và lấy một chi tiết hoa văn. [Chim Trong Dong.PNG](https://commons.wikimedia.org/wiki/File:Chim_Trong_Dong.PNG)
- VuThiAnh, ảnh hiện vật Ngọc Lũ. Tác giả đưa vào phạm vi công cộng. Bảng duyệt thu nhỏ ảnh. [Ngoc Lu.jpg](https://commons.wikimedia.org/wiki/File:Ngoc_Lu.jpg)
- Doremon360, đồ họa mặt trống Hoàng Hạ. Hình thu nhỏ và phần trích vành chim dùng theo CC BY-SA 4.0. [Hoang Ha bronze drum surface.JPG](https://commons.wikimedia.org/wiki/File:Hoang_Ha_bronze_drum_surface.JPG) · [Giấy phép](https://creativecommons.org/licenses/by-sa/4.0/)
