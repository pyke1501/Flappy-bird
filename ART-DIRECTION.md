# Art Direction — World of Cosmetics v1.3.0

Thiết kế dưới đây ghi lại bản v1.3.0. Từ v1.3.1, Chim Lạc B “Cánh khắc nổi” là mẫu chuẩn đã duyệt. Mười bộ dùng chung tiêu chí về đường bao ở kích thước chơi, độ tách lớp tại khe cột và mật độ hiệu ứng. [Hồ sơ mỹ thuật v1.3.1](ART-OVERHAUL.md) · [Tư liệu theo từng bộ](ART-REFERENCES.md)

Mười bộ chia sẻ kỹ thuật dựng sprite và nhịp hình của Classic. Mỗi bộ có silhouette, vật liệu cột, lớp cảnh và họa tiết trail riêng. Ưu tiên vẽ sprite pixel gốc trong repository và dựng cảnh bằng Canvas. Thử trước Vietnam Heritage và Celestial Dragon để đặt chuẩn cho nhóm phổ thông và Mythic.

| Bộ | Chim và chuyển động | Cột và cảnh | Trail |
|---|---|---|---|
| Vietnam Heritage | Chim Lạc mỏ dài, cánh gập–mở với họa tiết trống đồng | Tre có mắt, viền xanh đậm, núi đá vôi nối lớp sương và mặt nước Hạ Long | Cánh sen tách thành hai nhịp, tan theo hướng bay |
| Sakura Dreams | Chim đuôi xẻ, cánh ngắn với họa tiết cánh hoa | Cột đỏ sơn mài có xà torii ở mép va chạm. Fuji, sương hồng và tán anh đào | Cánh anh đào xoay chậm |
| Nordic Aurora | Chim tuyết cánh tam giác, đuôi pha lê gấp khúc | Lõi cột băng đục và mặt cắt sắc. Rặng núi xanh cùng dải cực quang | Tinh thể lục giác giảm sáng dần |
| Egyptian Gold | Chim ưng cánh nhọn, vòng cổ và mảng cánh vàng xen đá lam | Cột khắc hình học, kim tự tháp và dải cát ở các lớp xa | Bụi vàng rơi thành hạt vuông nhỏ |
| Tropical Paradise | Toucan mỏ lớn với thân tối và cổ sáng | Cột gỗ rừng đầu cắt rõ, tán lá và đảo biển màu lam ngọc | Bong bóng có viền trắng mảnh |
| Cyber Tokyo | Chim robot đầu vuông, cánh gập dạng bản lề | Gate kim loại có lõi neon giới hạn trong khung cột. Đường ray và skyline tương lai | Ô điểm ảnh rời thành cụm, ánh sáng ổn định |
| Inferno Kingdom | Phượng hoàng đuôi ba nhánh, lông lửa chuyển động theo nhịp cánh | Cột đá đen có lõi dung nham. Núi lửa, tro xa và chân trời đỏ sẫm | Tàn lửa và hạt than nhỏ giảm độ sáng |
| Lost Atlantis | Chim thủy vệ có vây và đuôi hình vỏ sò | Viền cột đá phối nhánh san hô bên trong thân. Cổng vòm và tia sáng dưới biển | Vòng gợn và hạt nước |
| Galaxy Expedition | Thân hình thiên thạch với vành cong và cánh hình phiến | Khung cổng vũ trụ dày, nền tinh vân có hành tinh nhiều lớp | Cụm bụi sao nhỏ kéo theo quỹ đạo |
| Celestial Dragon | Rồng sừng cong với râu chuyển động lệch pha, thân và cánh có silhouette riêng | Cột mây–ngọc có vòng khóa kim loại. Đảo nổi, mái đền và tầng mây thiên cung | Vòng mây vàng đứt đoạn kèm hạt sáng thưa |

## Tiêu chuẩn render và nghiệm thu

- Chim căn theo tâm sprite Classic. Cánh, râu và đuôi là hình ảnh. Biên va chạm vẫn do engine quyết định. Cột trên và dưới dùng chung bề rộng, mép cap luôn đọc được trên nền và trail.
- Background có tối đa số lớp cần để tạo chiều sâu. Trail dùng số particle giới hạn, đặt dưới chim và HUD. Tùy chọn giảm chuyển động làm tĩnh preview và tắt chuyển động phụ. Preview dừng khi modal đóng hoặc tab bị ẩn.
- Có thumbnail mỗi món, contact sheet 40 món, 10 ảnh phối bộ và 10 cảnh gameplay chạy cùng replay mẫu. Xem ảnh ở kích thước game thật, với 7 viewport chính và 2 bố cục ngang. So biên va chạm, khoảng trống, độ tương phản, hình dạng khi thu nhỏ và sự phân biệt của cả mười bộ.
- Hình ảnh vẽ bằng Canvas từ `cosmetic-art.js`. [Nguồn tài nguyên](ASSET-LICENSES.md) · [Contact sheet](artifacts/world-of-cosmetics/contact-sheet.png)
