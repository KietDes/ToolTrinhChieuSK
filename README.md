# TKUP Show — Tool trình chiếu sự kiện

Điều khiển toàn bộ phần nhìn và phần nghe của một sự kiện trên một màn hình, xuất hình ra màn LED/máy chiếu ở cửa sổ riêng (giống OBS).

## Tính năng

- **Hai màn hình**: *Xem trước* và *Đang chiếu*. Bấm 1 lần để xem trước, bấm đúp hoặc nút **CHIẾU** (Enter) để đưa lên màn show.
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

## Dùng bản đóng gói

Tải file `TKUP-Show-x.y.z.exe` ở mục Releases, đặt vào một thư mục riêng rồi chạy. Mọi dữ liệu (file nhập vào, cấu hình, nhật ký) nằm trong thư mục `DuLieu` cạnh file chạy — chép cả thư mục sang máy khác là mang theo được toàn bộ chương trình sự kiện.

## Phím tắt

| Phím | Tác dụng |
| --- | --- |
| Enter | Chiếu nguồn đang xem trước |
| → / PageDown / Space | Slide sau |
| ← / PageUp | Slide trước |
| B | Màn đen |
| F | Nhỏ dần nhạc |
| Esc | Huỷ hẹn giờ |
| Ctrl+Shift+O | Đóng màn show |

## Chạy từ mã nguồn

Cần Node.js 20 trở lên.

```
npm install
npm start
npm run build
```

## Lưu ý khi làm sự kiện

- Video nên là MP4 (H.264 + AAC). File MOV/HEVC/ProRes có thể không phát được.
- PowerPoint nhập vào thành ảnh tĩnh: hiệu ứng động và video nhúng trong slide không chạy. Video cần chiếu hãy đưa vào tab Video.
- Nếu để tool trong Google Drive, hãy bật "Có sẵn khi ngoại tuyến" cho thư mục để file không phải tải về giữa chừng.
