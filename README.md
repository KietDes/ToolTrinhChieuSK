# TKUP Show — Tool trình chiếu sự kiện

Điều khiển toàn bộ phần nhìn và phần nghe của một sự kiện trên một màn hình, xuất hình ra màn LED/máy chiếu ở cửa sổ riêng (giống OBS).

## Tính năng

- **Cảnh nhanh**: ghim banner, video, slide hay dùng thành một hàng nút (giống danh sách Scenes của OBS) để chuyển cảnh bằng một cú bấm.
- **Hai màn hình**: *Xem trước* và *Đang chiếu*. Bấm 1 lần để xem trước, bấm đúp hoặc nút **CHIẾU** (Enter) để đưa lên màn show.
- **Bàn trộn âm** (giống Audio Mixer của OBS): đồng hồ mức âm và cần kéo cho Tổng, Nhạc, Video; nút tắt tiếng toàn bộ. Mọi âm thanh phát từ máy điều khiển, màn show chỉ có hình.
- **Sự kiện**: đặt tên sự kiện; xong thì bấm **Lưu & kết thúc** để cất trọn bộ video, ảnh, slide, cấu hình vào thư mục `SuKien` và dọn sạch tool (giữ lại nhạc). Có thể mở lại sự kiện đã lưu.
- **Màn show riêng**: chọn màn hình LED để chiếu toàn màn hình, hoặc mở dạng cửa sổ tự kéo.
- **Nhạc sự kiện**: mỗi bài một ô, bấm là phát. Nút **NHỎ DẦN RỒI TẮT** (phím F), lặp lại, âm lượng riêng từng bài.
- **Slide**: nhập PowerPoint (cần máy có PowerPoint), PDF (Canva / Google Slides tải về), bộ ảnh, hoặc dán link Google Slides. Slide được dựng thành ảnh ngang 3840px.
- **Banner**: nhập nhiều ảnh, tự chuyển theo số giây đặt trước.
- **Video**: phát, tua, lặp; chọn hành động khi video hết.
- **Video chờ**: danh sách video/ảnh tự chạy lần lượt và lặp lại trước giờ sự kiện.
- **Quay số**: theo danh sách (dán từ Excel, tên + mã) hoặc theo dãy số; không trúng lặp; xuất kết quả CSV.
- **Hẹn giờ**: sau N giây tự chuyển cảnh và/hoặc đổi nhạc theo cấu hình.
- **Nhật ký & góp ý**: mọi thao tác được ghi kèm thời gian và trạng thái; nút Góp ý lưu kèm ngữ cảnh.
- Giao diện sáng / tối theo bộ nhận diện TKUP.

## Cách chạy

1. Tải file `TKUP-Show-x.y.z.zip` (bản đầy đủ, có sẵn Node.js), giải nén ra một thư mục riêng.
2. Bấm đúp `TKUP-Show.bat`. Một cửa sổ đen nhỏ hiện ra (giữ nó mở trong suốt sự kiện) và bảng điều khiển mở trong Microsoft Edge hoặc Chrome.
3. Bấm **Mở màn Show**. Nếu máy đang cắm màn hình thứ hai, màn show mở sẵn trên đó; nếu không, kéo cửa sổ sang màn LED. **Bấm đúp vào màn show** để chiếu toàn màn hình (việc bấm này cũng cho phép video phát có tiếng).
4. Đóng bảng điều khiển thì tool tự tắt sau khoảng nửa phút.

Tool chỉ chạy trên máy của bạn (địa chỉ `127.0.0.1`), không cần mạng trừ khi nhập slide từ link Google Slides. Mọi dữ liệu (file nhập vào, cấu hình, nhật ký, file xuất) nằm trong thư mục `DuLieu` cạnh file chạy — chép cả thư mục sang máy khác là mang theo được toàn bộ chương trình sự kiện.

Yêu cầu: Windows 10/11 có Microsoft Edge hoặc Chrome. Nhập file PowerPoint cần máy có cài PowerPoint.

## Phím tắt

| Phím | Tác dụng |
| --- | --- |
| Enter | Chiếu nguồn đang xem trước |
| → / PageDown / Space | Slide sau |
| ← / PageUp | Slide trước |
| B | Màn đen |
| F | Nhỏ dần nhạc |
| Esc | Huỷ hẹn giờ |
| Bấm đúp vào màn show | Bật / tắt toàn màn hình |

## Chạy từ mã nguồn

Cần Node.js 20 trở lên, không cần cài thêm thư viện nào.

```
node server.js
```

## Lưu ý khi làm sự kiện

- Loa của hội trường phải nối với máy điều khiển (nơi chạy tool): cả nhạc và tiếng video đều phát từ đó.
- Mỗi video có nhãn độ phân giải gốc. Nhãn vàng (dưới 720p) nghĩa là video sẽ mờ khi phóng lên màn LED 1920×1080; hãy xin file gốc từ 1080p.
- Video nên là MP4 (H.264 + AAC). File MOV/HEVC/ProRes có thể không phát được.
- PowerPoint nhập vào thành ảnh tĩnh: hiệu ứng động và video nhúng trong slide không chạy. Video cần chiếu hãy đưa vào tab Video.
- Nếu để tool trong Google Drive, hãy bật "Có sẵn khi ngoại tuyến" cho thư mục để file không phải tải về giữa chừng.
