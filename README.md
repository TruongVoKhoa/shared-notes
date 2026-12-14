# Ghi chú chung — phiên bản khởi đầu

Ứng dụng ghi chú dạng bảng nhiều cột, chạy trên Windows/macOS/iPad/iPhone/Android bằng trình duyệt. Giao diện hỗ trợ chế độ sáng/tối, tìm kiếm, ghim ghi chú, kéo thả ghi chú, đính kèm nhiều ảnh, xuất/nhập JSON.

## 1. Chạy thử trên Windows

1. Cài Node.js bản LTS: https://nodejs.org/
2. Giải nén thư mục này.
3. Mở thư mục bằng VS Code.
4. Mở Terminal và chạy:

```bash
npm install
npm run dev
```

5. Mở địa chỉ localhost hiện trong Terminal (thường là http://localhost:5173).

Ở chế độ chưa cấu hình Cloudflare, dữ liệu được lưu trong trình duyệt hiện tại. Ảnh demo giới hạn 1,5 MB/ảnh và không đồng bộ giữa thiết bị.

## 2. Chuẩn bị Cloudflare để dùng trực tuyến

Cần tạo tài khoản Cloudflare (gói miễn phí), cài Wrangler:

```bash
npm install -g wrangler
wrangler login
```

Tạo D1 và R2:

```bash
cd worker
wrangler d1 create shared-notes
wrangler r2 bucket create shared-notes-images
```

Cloudflare trả về `database_id`. Mở `worker/wrangler.toml`, thay `REPLACE_WITH_D1_DATABASE_ID` bằng ID đó.

Tạo bảng dữ liệu:

```bash
wrangler d1 execute shared-notes --remote --file=schema.sql
```

Triển khai Worker:

```bash
wrangler deploy
```

Ghi lại URL Worker được trả về, ví dụ `https://shared-notes-api.<ten-tai-khoan>.workers.dev`.

## 3. Kết nối giao diện với Worker

Tại thư mục gốc dự án, sao chép `.env.example` thành `.env` rồi sửa:

```env
VITE_API_BASE=https://URL-WORKER-CUA-BAN
```

Chạy lại giao diện:

```bash
npm run dev
```

Bấm **Tạo bảng trực tuyến**. Ứng dụng tạo đường dẫn có mã chia sẻ ngẫu nhiên và sao chép vào clipboard. Gửi đường dẫn đó cho người khác để cùng chỉnh sửa.

## 4. Đưa giao diện lên Cloudflare Pages

Tại thư mục gốc:

```bash
npm run build
```

Trong Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git (hoặc upload thư mục build).

Build command: `npm run build`  
Build output directory: `dist`

Đặt biến môi trường `VITE_API_BASE` trong cấu hình build của Pages thành URL Worker. Sau khi thay biến, chạy deploy lại.

## 5. Cách chia sẻ và giới hạn bảo mật

- Không có tài khoản, đăng nhập hoặc phân quyền. Ai có đường dẫn chứa mã bí mật đều có thể xem, thêm, sửa và xóa nội dung.
- Không đăng đường dẫn bảng ở nơi công khai nếu nội dung riêng tư.
- API kiểm tra mã chia sẻ ở phía máy chủ; mã được lưu dạng SHA-256 trong D1.
- Mỗi ảnh tải lên tối đa 5 MB; chỉ chấp nhận MIME type hình ảnh.
- Bản hiện tại đồng bộ bằng cách kiểm tra máy chủ định kỳ khoảng 4 giây, chưa phải WebSocket tức thời.
- Nếu hai người sửa cùng một bảng đúng thời điểm, phiên bản cũ sẽ bị từ chối để tránh ghi đè âm thầm. Người dùng cần tải lại trang.
- Cần bổ sung rate limiting/chống spam, quản lý xóa ảnh không còn sử dụng, lịch sử phiên bản và kiểm thử tải trước khi dùng rộng rãi.

## 6. Sao lưu

Nút tải xuống xuất toàn bộ dữ liệu bảng thành JSON. Nút tải lên cho phép khôi phục JSON. Ảnh đã tải lên Cloudflare R2 hiện được lưu riêng; bản JSON chỉ chứa URL ảnh, vì vậy khi sao lưu cần giữ cả bucket R2. Không xóa bucket nếu muốn giữ ảnh.

## Cấu trúc

- `src/`: giao diện React
- `worker/src/index.js`: API Cloudflare Worker
- `worker/schema.sql`: cấu trúc D1
- `worker/wrangler.toml`: cấu hình Worker
