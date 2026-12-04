# Flappy Bird v1.2.3 — Classic Sound Effects Update

## Tài nguyên

Ba MP3 do chủ dự án cung cấp được sao chép nguyên byte vào `assets/sounds/`. Cả ba có sample rate 44.100 Hz. Thời lượng dưới đây do Chrome đo sau khi giải mã.

| Tệp | Thời lượng | Dung lượng | SHA-256 |
|---|---:|---:|---|
| `flappy_wing.mp3` | 0,341 giây | 10.074 byte | `1707629b9c27a7f6d89b936397995945e32a7f78cea19035b253ba573e7b365d` |
| `flappy_point.mp3` | 0,730 giây | 18.851 byte | `e6933d1b5ee7ebe18a65ec8a1b9e88fdd38dbe176f23a3b590e41ef3a49e7d90` |
| `flappy_hit.mp3` | 0,890 giây | 23.239 byte | `8aa8e092e841c5e9141eff2c713cfe39243f06859dd70e5ee3c3ca7da2da74f7` |

## Sự kiện và phát lại

- `flap()` phát wing khi thao tác đã bắt đầu lượt hoặc tạo flap trong lượt. Trong thời gian chờ phiên online, thao tác có thể mở khóa audio để chuẩn bị nhưng chưa phát wing.
- `scorePipe()` phát point sau khi tăng điểm. `triggerCrash()` phát hit ở lần chuyển trạng thái do va chạm. Hai nhánh online và offline dùng chung các điểm gọi này.
- Bỏ bộ sample nhúng, thay flap/score/hit bằng MP3 mới và bỏ die/swoosh. Game Over, PLAY AGAIN, modal, kỷ lục và phần thưởng không có hiệu ứng riêng.
- Audio Manager tải sớm ba tệp, tạo một AudioContext từ thao tác người chơi và giải mã mỗi tệp một lần. Flap đầu được phép chờ tối đa 160 ms để audio sẵn sàng. Các âm khác phát ngay khi buffer sẵn sàng. Wing có hai voice, point và hit mỗi loại một voice. Mute và reset dừng voice đang phát. Các buffer đã tải dùng được khi mất mạng.
- Electron giữ trang `file://` và đọc ba MP3 đi kèm qua preload. Kênh IPC chỉ phục vụ ba tên hiệu ứng từ frame chính của trang game.

## Kiểm thử và Preview

`npm.cmd test` chạy 33 bài. `npm.cmd run test:browser` kiểm thử giải mã, sự kiện, số voice, mute, offline và các luồng hồi quy. Có thể đặt `CHROME_BIN` trỏ tới Edge để chạy cùng bộ. Chế độ `TEST_AUDIO_PREVIEW=1` kiểm thử giao diện và MP3 qua HTTPS, đồng thời chuyển request gameplay, highscore và Economy về fixture cục bộ.

Chrome và Edge đã chạy bộ hồi quy. Firefox 127 giải mã đủ ba MP3 và phát được từ thao tác Space. Bản Windows v1.2.3 ở `artifacts/electron-v1.2.3/win-unpacked/` đã giải mã đủ ba tệp từ `app.asar`. Safari, thiết bị di động vật lý, nghe thực tế và đo độ trễ đầu ra chưa được kiểm thử.

Deployment Preview `a3afcb5c-0655-4afb-aa7d-90961311c939`, nhánh `leaderboard-preview`. Build lấy từ cây làm việc v1.2.3 trên commit nền `67f8423`. Ba MP3 trên alias và URL cố định đều trả `audio/mpeg` và khớp SHA-256 nguồn. Deployment Production tại thời điểm nghiệm thu là `13f8f901-fae5-48e7-9ef7-96e60e7f6156`. [Preview](https://leaderboard-preview.flappy-bird-bfw.pages.dev/) · [Deployment v1.2.3](https://a3afcb5c.flappy-bird-bfw.pages.dev/)
