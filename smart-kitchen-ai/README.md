# Smart Kitchen AI – Bếp thông minh

Ứng dụng quản lý nguyên liệu, hạn sử dụng, công thức, thực đơn và danh sách mua sắm. Dự án gồm Mobile (Expo), API (Node.js + Express), database MySQL và dịch vụ AI nhận diện ảnh (Python, tùy chọn). Admin Web là phần tùy chọn.

## Chạy ứng dụng mỗi lần làm việc

### Chuẩn bị một lần

- Cài Node.js LTS, npm, Python 3 và MySQL.
- Cài dependencies trong từng thư mục (chỉ cần chạy lại sau khi cập nhật dependencies):

```bash
cd backend && npm install
cd ../mobile && npm install
cd ../admin-web && npm install
```

- Cấu hình `backend/.env` với thông tin MySQL (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) và các API key cần dùng. Không chia sẻ file `.env`.
- Cấu hình `mobile/.env` để app truy cập backend. Trên điện thoại, thay IP máy tính cho `localhost`:

```env
EXPO_PUBLIC_API_URL=http://IP_MAY_TINH:3000
```

Lấy IP Wi-Fi trên Mac bằng `ipconfig getifaddr en0`. App gửi ảnh qua cùng URL backend.

### Cài ngrok một lần (tùy chọn)

Dùng ngrok nếu iPhone không truy cập được máy tính qua Wi-Fi/LAN hoặc cần HTTPS cho đăng nhập Google trong Expo Go. Không mở tunnel cho MySQL cổng `3306`. Cài và liên kết tài khoản theo [hướng dẫn ngrok](https://ngrok.com/docs/start):

```bash
brew install ngrok
ngrok config add-authtoken <NGROK_AUTHTOKEN>
```

### Mỗi lần chạy ứng dụng

Thực hiện theo thứ tự dưới đây. Mỗi terminal phải tiếp tục chạy; không đóng terminal của backend, AI hoặc ngrok khi app còn sử dụng dịch vụ đó.

**Bước 1 – Khởi động MySQL**

Khởi động MySQL bằng ứng dụng/dịch vụ đã cài trên máy. Backend cần MySQL hoạt động trước khi chạy.

**Bước 2 – Terminal 1: chạy API backend**

```bash
cd backend
npm start
```

API chạy ở `http://localhost:3000`. Kiểm tra `http://localhost:3000/api/health`.

**Bước 3 – Terminal 2: chạy AI (chỉ cần khi quét ảnh)**

Model đã train cần có tại `backend/model/best.pt`. Cài thư viện Python một lần:

```bash
cd backend
python3 -m pip install -r requirements-ai.txt
```

Sau đó chạy dịch vụ AI trong Terminal 2:

```bash
cd backend
python3 -m uvicorn src.ai_service.app:app --host 0.0.0.0 --port 8000
```

Chỉ cần giữ terminal này mở khi dùng chức năng quét. Kiểm tra tại `http://localhost:8000/health`; thử API tại `http://localhost:8000/docs`.
YOLO khoanh vùng nguyên liệu; nếu có `backend/model/convnext_food_75.pth.tar`, ConvNeXt đưa thêm gợi ý thịt/hải sản chưa được khoanh vùng. Các gợi ý này mặc định không được chọn để lưu vào kho.

**Bước 4 – mở tunnel ngrok (tùy chọn, nếu iPhone không dùng được LAN)**

Mở Terminal 3 để đưa backend cổng `3000` ra HTTPS:

```bash
ngrok http 3000
```

Chép địa chỉ HTTPS ngrok hiển thị (ví dụ `https://ten-duoc-cap.ngrok-free.dev`), kiểm tra địa chỉ đó cộng `/api/health`, rồi đặt URL thật vào `mobile/.env`:

```env
EXPO_PUBLIC_API_URL=https://ten-duoc-cap.ngrok-free.dev
```

Nếu dùng đăng nhập Google trong Expo Go, đặt cùng origin vào `backend/.env` và thêm origin đó vào **Authorized JavaScript origins** của Google OAuth Web Client:

```env
GOOGLE_EXPO_WEB_ORIGIN=https://ten-duoc-cap.ngrok-free.dev
```

Quét ảnh dùng cùng tunnel cổng `3000`. Backend chuyển ảnh sang dịch vụ AI ở cổng `8000` trên cùng máy. Để build APK, đặt cùng URL HTTPS vào `EXPO_PUBLIC_API_URL` trong môi trường EAS `preview`. Nếu sửa `GOOGLE_EXPO_WEB_ORIGIN`, khởi động lại backend. Mỗi khi đổi `mobile/.env`, khởi động lại Expo.

**Bước 5 – Terminal cuối: chạy ứng dụng Expo**

Chỉ chạy Expo sau khi đã chọn URL LAN/ngrok và cập nhật xong `mobile/.env`:

```bash
cd mobile
npx expo start -c
```

Quét QR bằng Expo Go trên iPhone. Dùng LAN thì iPhone và máy tính cần cùng Wi-Fi; không dùng `localhost` làm địa chỉ API trên điện thoại. Nếu chỉ chạy web, nhấn `w` trong terminal Expo. Giữ các terminal ngrok mở khi đang dùng tunnel; dừng dịch vụ bằng **Ctrl + C**.

### Chạy Admin Web (tùy chọn)

Sau khi backend đã chạy, mở terminal khác:

```bash
cd admin-web
npm run dev
```

Mở địa chỉ `Local` mà Vite in ra (thường là `http://localhost:5173`).

## Cài đặt database lần đầu

Tạo database MySQL và điền thông tin kết nối vào `backend/.env`. Với database đã có, chạy migration một lần sau khi cập nhật code/schema:

```bash
cd backend
npm run migrate
node scripts/migrate-admin-preferences.js
```

Migration cập nhật cấu trúc database hiện có, không tạo toàn bộ database từ đầu. Sao lưu database trước khi chạy migration.

## Web trên trình duyệt

Khởi động MySQL và backend trước. Khi chạy web trên cùng máy với backend, dùng `http://localhost:3000` cho phiên Expo Web. Nếu đang chạy Expo Go trên điện thoại, giữ terminal đó mở và giữ URL LAN hoặc HTTPS trong `mobile/.env`.

Từ thư mục gốc, mở terminal riêng cho web:

```bash
cd mobile
EXPO_PUBLIC_API_URL=http://localhost:3000 npx expo start --web --port 8082
```

Mở [http://localhost:8082](http://localhost:8082). Cổng `8082` cho phép chạy web song song với Expo Go trên cổng `8081`.

Nếu Expo báo thiếu gói web, cài trong thư mục `mobile` rồi chạy lại lệnh trên:

```bash
npx expo install react-native-web react-dom @expo/metro-runtime
```

Một số tính năng dựa vào camera, thông báo hoặc module native có thể khác trên web so với iPhone.

## Gỡ lỗi nhanh

- **App không gọi được backend:** xác nhận API và MySQL đang chạy; kiểm tra `EXPO_PUBLIC_API_URL`, IP máy tính và cùng mạng Wi-Fi. Không dùng `localhost` trên điện thoại.
- **Không quét được ảnh:** kiểm tra `http://localhost:8000/health` trên máy chạy backend, rồi thử đăng xuất và đăng nhập lại nếu app báo phiên đã hết hạn.
- **Thiếu thư viện sau khi cập nhật code:** chạy lại `npm install` trong đúng thư mục (`backend`, `mobile` hoặc `admin-web`).
- **Cổng đang được dùng:** dừng tiến trình cũ bằng `Ctrl + C` hoặc chọn cổng khác nếu công cụ đề nghị.

Để dừng một dịch vụ, quay lại terminal tương ứng và nhấn `Ctrl + C`.

**Repository:** https://github.com/haily-github05/DACN2
