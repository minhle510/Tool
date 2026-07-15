# CONTEXT: Công cụ soạn thảo hợp đồng (Demo — Admin tool)

> File này là context cho Claude Code (Sonnet). Đọc kỹ toàn bộ trước khi code.
> **Kèm theo project 2 file gốc**: `Hợp_đồng_đại_trà.docx` và `Hợp_đồng_Chi_tiết.docx`.

---

## 0. Bối cảnh & mục tiêu

Khách hàng là **công ty XNK hàng Trung Quốc**, đóng vai **BÊN A (bên bán)** cố định trong mọi hợp đồng. Cần 1 công cụ demo:

- Soạn hợp đồng từ **2 mẫu template có sẵn** (đại trà & chi tiết).
- Các trường thông tin chỉnh sửa dễ dàng trên 1 **canvas** (form bên trái + preview A4 bên phải, cập nhật real-time).
- **Tự động hoàn thiện** các trường tính toán: thành tiền, thuế, tổng, số tiền bằng chữ, tiền từng đợt thanh toán.
- Thông tin **Bên A cố định**, sửa được & **lưu lại** dùng cho lần sau.
- 1 **trang admin** chứa công cụ này. Chừa sẵn chỗ để lát thêm công cụ **tính phí vận chuyển nhiều lô hàng** (mục 10).

Đây là demo. Sau này tích hợp vào hệ thống quản lý lớn hơn → code sạch, dễ tách module.

---

## 1. Quyết định kỹ thuật (đã chốt)

| Hạng mục | Chốt |
|---|---|
| Stack | **HTML/CSS/JS thuần, 1 file** `index.html` (hoặc tách js/css nếu gọn hơn). Không framework, không build tool. |
| Xuất file | **Cả .docx và PDF**, chuẩn **giấy A4** |
| Lưu dữ liệu | **localStorage** (miễn phí, không server) |
| Font văn bản | **Times New Roman** (chuẩn văn bản hành chính VN) |

### Thư viện (dùng qua CDN)
- **DOCX**: `html-docx-js` → `https://unpkg.com/html-docx-js/dist/html-docx.js` (convert khối HTML preview → file .docx).
- **PDF**: **KHÔNG dùng thư viện**. Dùng `window.print()` + CSS `@page A4`. Lý do: chữ vector nét căng, tiếng Việt không lỗi font, file nhẹ, đúng A4 tuyệt đối. Người dùng bấm nút "Xuất PDF" → hộp thoại in hiện ra → chọn "Save as PDF / Lưu thành PDF".
  - (Nếu muốn nút tải PDF thẳng không qua hộp thoại, có thể thêm `html2pdf.js`, nhưng KHÔNG khuyến nghị vì render bằng ảnh, chữ mờ và nặng. Ưu tiên print.)

---

## 2. Cách lấy nội dung 2 template

**KHÔNG gõ lại nội dung hợp đồng.** Hãy `pandoc -t markdown` hoặc đọc trực tiếp 2 file `.docx` đã kèm để lấy **nguyên văn điều khoản pháp lý**, rồi:

1. Giữ nguyên 100% wording các điều khoản.
2. Thay các **trường biến đổi** (mục 4) bằng placeholder `{{tenTruong}}`.
3. Dựng thành 2 chuỗi HTML template trong JS: `TEMPLATE_DAI_TRA` và `TEMPLATE_CHI_TIET`.

Khác biệt 2 mẫu:
- **Đại trà** = "HỢP ĐỒNG MUA BÁN", 8 điều, KHÔNG phụ lục. Thanh toán **4 đợt** (40/40/17/3%).
- **Chi tiết** = "HỢP ĐỒNG KINH TẾ", 10 điều + **Phụ lục I** (thông số kỹ thuật máy) + **Phụ lục II** (mẫu sản phẩm). Thanh toán **5 đợt** (40/70/20/7/3% — lũy kế, xem mục 4.4).

> **Phụ lục I & II** (chi tiết): thông số kỹ thuật thay đổi theo từng máy → **KHÔNG hardcode**. Để dạng khối `contenteditable` (rich text) cho người dùng tự dán/sửa, có nút bật/tắt phụ lục.

---

## 3. Bố cục UI (trang admin)

Thanh điều hướng (tab) bên trên hoặc sidebar trái:

- **Tab 1 — Soạn hợp đồng** (làm trước, đầy đủ)
- **Tab 2 — Tính phí vận chuyển** (chỉ dựng khung placeholder "Đang phát triển", spec ở mục 10)
- **Tab 3 — Cài đặt Bên A** (form sửa & lưu thông tin Bên A vào localStorage)

### Tab 1 — layout 2 cột
- **Cột trái (Form nhập)** — cuộn được:
  1. Chọn loại HĐ: radio `Đại trà` / `Chi tiết`.
  2. Thông tin hợp đồng: số HĐ, ngày/tháng/năm, địa điểm ký.
  3. Thông tin **Bên B**: tên cty, địa chỉ, đại diện, chức vụ, MST, điện thoại, (số TK + ngân hàng — optional).
  4. **Bảng hàng hóa**: các dòng {STT, tên sản phẩm, ĐVT, số lượng, đơn giá}. Nút **+ Thêm dòng** / **xóa dòng**. Cột "Thành tiền" tự tính, không cho sửa.
  5. Thuế suất GTGT: input số, mặc định **8**(%).
  6. **Các đợt thanh toán**: danh sách {% , điều kiện(text)}. Tự fill mặc định theo loại HĐ. Cho sửa % và điều kiện. Tiền mỗi đợt tự tính.
  7. (Chi tiết) Toggle "Kèm Phụ lục I / II" + ô rich text.
  8. Nút: **Lưu nháp**, **Xuất PDF**, **Xuất DOCX**, **Danh sách HĐ đã lưu**.

- **Cột phải (Preview A4)**: `<div id="preview">` render hợp đồng đúng khổ A4 (rộng 210mm), cập nhật **real-time** mỗi khi form thay đổi (event `input`). Đây chính là khối được in ra PDF và convert DOCX.

---

## 4. Data model & logic auto-fill

### 4.1 Bên A (cố định — lưu localStorage key `benA`)
Điền sẵn giá trị mặc định lấy từ file gốc:
```js
const benA_default = {
  tenCty: "CÔNG TY TNHH TM DỊCH VỤ KINSON",
  diaChi: "Số 2, Ngõ 785 Nguyễn Khoái, Phường Lĩnh Nam, Thành phố Hà Nội, Việt Nam",
  daiDien: "Ông Nguyễn Sơn Tùng",
  chucVu: "Giám đốc",
  mst: "0110627361",
  dienThoai: "058.880.8880",
  taiKhoan: "6084666888",
  nganHang: "Ngân hàng TMCP Quân Đội (MB Bank)"
};
```
Tab 3 cho sửa & lưu đè. Khi load app: nếu localStorage có `benA` thì dùng, không thì dùng default.

### 4.2 Bên B (biến theo hợp đồng)
`{ tenCty, diaChi, daiDien, chucVu, mst, dienThoai, taiKhoan?, nganHang? }`

### 4.3 Hàng hóa & tính tiền
```
thanhTien(dòng) = soLuong * donGia
tongTruocThue  = Σ thanhTien
tienThue       = tongTruocThue * thueSuat/100      // mặc định 8%
tongThanhToan  = tongTruocThue + tienThue
bangChu        = docSoBangChu(tongThanhToan)       // xem mục 5
```
Định dạng số: phân cách hàng nghìn bằng dấu chấm `.` (chuẩn VN), vd `1.933.200.000`. Dùng `new Intl.NumberFormat('vi-VN')` hoặc tự viết.

### 4.4 Các đợt thanh toán
`tienDot = round(tongThanhToan * phanTram / 100)`. Cho user sửa %. Điều kiện là text tự do.

Mặc định **Đại trà** (4 đợt): 40% / 40% / 17% / 3%.
Mặc định **Chi tiết** (5 đợt): 40% / 70% / 20% / 7% / 3%.
> Lưu ý mẫu chi tiết đợt 2 ghi "70% (khấu trừ 40% tạm ứng)" = **lũy kế**, thực trả thêm 30%. Giữ nguyên câu chữ điều kiện lấy từ file gốc; phần **số tiền hiển thị** để tính theo % ghi trong điều kiện là đủ cho demo (không cần tính lũy kế phức tạp). Nếu muốn chuẩn hơn, thêm cột "Thực trả đợt này" = chênh lệch % lũy kế — nhưng KHÔNG bắt buộc cho demo.

---

## 5. Hàm đọc số ra chữ tiếng Việt (BẮT BUỘC dùng bản này)

Đây là phần dễ sai nhất. Dùng nguyên hàm dưới, đã xử lý: "mốt", "lăm", "lẻ", "mươi", nhóm nghìn/triệu/tỷ, viết hoa chữ đầu, hậu tố "đồng" + "./." :

```js
function docSoBangChu(soTien) {
  soTien = Math.round(Number(soTien) || 0);
  if (soTien === 0) return "Không đồng./.";

  const chuSo = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
  const hangLon = ['', ' nghìn', ' triệu', ' tỷ'];

  // đọc 1 nhóm 3 chữ số; coDauNhom=true nếu phía trước còn nhóm (để đọc "không trăm", "lẻ")
  function docNhom(num, coDauNhom) {
    const tram = Math.floor(num / 100);
    const chuc = Math.floor((num % 100) / 10);
    const dv   = num % 10;
    let s = '';
    if (tram > 0) {
      s += chuSo[tram] + ' trăm';
    } else if (coDauNhom && (chuc > 0 || dv > 0)) {
      s += 'không trăm';
    }
    if (chuc > 1) {
      s += ' ' + chuSo[chuc] + ' mươi';
      if (dv === 1) s += ' mốt';
      else if (dv === 5) s += ' lăm';
      else if (dv > 0) s += ' ' + chuSo[dv];
    } else if (chuc === 1) {
      s += ' mười';
      if (dv === 5) s += ' lăm';
      else if (dv > 0) s += ' ' + chuSo[dv];
    } else if (dv > 0) { // chuc === 0
      s += (s ? ' lẻ ' : '') + chuSo[dv];
    }
    return s.trim();
  }

  // tách thành các nhóm 3 chữ số (từ phải sang trái)
  const nhom = [];
  let n = soTien;
  while (n > 0) { nhom.unshift(n % 1000); n = Math.floor(n / 1000); }

  let ket = '';
  const soNhom = nhom.length;
  for (let i = 0; i < soNhom; i++) {
    const num = nhom[i];
    const viTriHang = soNhom - 1 - i; // 0=đơn vị,1=nghìn,2=triệu,3=tỷ...
    if (num === 0) continue;
    const coDauNhom = (ket !== ''); // đã có nhóm đọc trước đó
    ket += (ket ? ' ' : '') + docNhom(num, coDauNhom) + hangLon[viTriHang % 4]
         + (viTriHang >= 4 ? ' tỷ'.repeat(Math.floor(viTriHang/4)) : '');
  }

  ket = ket.trim();
  ket = ket.charAt(0).toUpperCase() + ket.slice(1);
  return ket + ' đồng./.';
}
// Test: docSoBangChu(1933200000) => "Một tỷ chín trăm ba mươi ba triệu hai trăm nghìn đồng./."
//       docSoBangChu(1749600000) => "Một tỷ bảy trăm bốn mươi chín triệu sáu trăm nghìn đồng./."
```
> Sau khi implement, **chạy test 2 giá trị trên** và đối chiếu với file gốc (đại trà: 1.933.200.000; chi tiết: 1.749.600.000). Nếu lệch, sửa hàm cho khớp trước khi tiếp tục.

---

## 6. Xuất PDF (print A4)

CSS:
```css
#preview {
  width: 210mm;
  min-height: 297mm;
  padding: 20mm;
  margin: 0 auto;
  background: #fff;
  font-family: "Times New Roman", serif;
  font-size: 13pt;
  line-height: 1.5;
  color: #000;
  box-sizing: border-box;
}
@media print {
  @page { size: A4; margin: 0; }        /* margin đã nằm trong padding #preview */
  body * { visibility: hidden; }
  #preview, #preview * { visibility: visible; }
  #preview { position: absolute; left: 0; top: 0; margin: 0; box-shadow: none; }
  .no-print { display: none !important; } /* ẩn form, nút khi in */
}
```
Nút "Xuất PDF" → `window.print()`.

---

## 7. Xuất DOCX (html-docx-js, A4)

```js
function xuatDocx() {
  const noiDung = document.getElementById('preview').innerHTML;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>
      body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.5;}
      table{border-collapse:collapse;width:100%;}
      td,th{border:1px solid #000;padding:4px;font-size:12pt;}
      h1,h2,h3{text-align:center;}
    </style></head><body>${noiDung}</body></html>`;

  // A4 portrait, lề 20mm ≈ 1134 twips (1 inch = 1440 twips)
  const blob = window.htmlDocx.asBlob(html, {
    orientation: 'portrait',
    margins: { top: 1134, right: 1134, bottom: 1134, left: 1134 }
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `HopDong_${soHopDong || 'demo'}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}
```
Lưu ý: html-docx-js giữ được heading, đoạn văn, bảng cơ bản. Bảng hàng hóa & bảng thông tin 2 bên phải là `<table>` HTML thật để convert đúng. Không dùng flexbox cho bảng.

---

## 8. localStorage schema

```
benA            -> object Bên A (mục 4.1)
danhSachHopDong -> array các HĐ đã lưu:
   { id, loai:'daiTra'|'chiTiet', soHopDong, ngayTao, benB, hangHoa[],
     thueSuat, cacDot[], phuLucI?, phuLucII? }
```
- **Lưu nháp**: push/update vào `danhSachHopDong` (dùng `id = Date.now()`).
- **Danh sách HĐ đã lưu**: modal liệt kê → bấm để load lại vào form, hoặc xóa.

---

## 9. Bảng placeholder cần thay trong template

Khi dựng `TEMPLATE_DAI_TRA` / `TEMPLATE_CHI_TIET` từ file gốc, thay các chỗ sau thành `{{...}}`:

| Placeholder | Nguồn |
|---|---|
| `{{soHopDong}}` | Số HĐ (form) |
| `{{ngay}} {{thang}} {{nam}}` | Ngày ký (form) |
| `{{diaDiemKy}}` | Địa điểm ký (form) |
| `{{benA.*}}` | Bên A (cố định) — tên, địa chỉ, đại diện, chức vụ, MST, ĐT, TK, ngân hàng |
| `{{benB.*}}` | Bên B (form) |
| `{{bangHangHoa}}` | HTML bảng hàng hóa sinh từ mảng hàng hóa |
| `{{tongTruocThue}}` `{{thueSuat}}` `{{tienThue}}` `{{tongThanhToan}}` | Tính toán |
| `{{bangChu}}` | `docSoBangChu(tongThanhToan)` |
| `{{dot1_tien}}`, `{{dot2_tien}}`... | Tiền từng đợt = %×tổng |
| `{{phuLucI}}` `{{phuLucII}}` | (Chỉ mẫu chi tiết) rich text optional |

Giữ nguyên toàn bộ chữ còn lại đúng như file gốc.

---

## 10. Tab 2 — Tính giá nhập hàng TQ & giá bán (LÀM ĐẦY ĐỦ)

### 10.1 Bối cảnh nghiệp vụ
Khách nhập máy từ nhà cung cấp (NCC) Trung Quốc rồi bán tại VN. Luồng chi phí:
1. Giá máy từ NCC, tính bằng **RMB** (`Đơn giá NCC`).
2. Ship nội địa trong TQ về cửa khẩu: **VC-TQ (RMB)**.
3. Quy đổi RMB → VND theo **Tỷ giá**.
4. Ship từ TQ về VN: máy cồng kềnh nên tính theo **thể tích m³** (đi xe tải to, tính khối), đơn giá ~**1.000.000 đ/m³** → **VC-VN (VNĐ)**.
5. Cộng lại = **giá vốn**. Thêm **% dự phòng bảo hành**.
6. Bán ra theo **biên lợi nhuận gross** mong muốn.

**Pain point cần giải quyết**: bình thường khách phải hỏi NCC "máy này bao nhiêu m³" rồi tính tay. Tool phải **tự tính m³ từ kích thước** → tự ra tiền ship → tự ra giá vốn & giá bán.

### 10.2 Công thức (ĐÃ KIỂM CHỨNG với bảng thực tế của khách)

Đơn vị: kích thước **mm**, giá NCC & VC-TQ **RMB**, còn lại **VNĐ**.

```
Thể tích (m³)     = Dài × Rộng × Cao / 1.000.000.000        // mm³ → m³
VC-VN (VNĐ)       = Thể tích × Số lượng × donGiaVCVN         // auto; CHO ĐÈ TAY nếu đã biết
Chi phí NCC (RMB) = (Đơn giá NCC + VC-TQ) × Số lượng
Quy đổi (VNĐ)     = Chi phí NCC (RMB) × Tỷ giá
Vốn trước BH      = Quy đổi + VC-VN
Chi phí bảo hành  = %BaoHanh × Vốn trước BH
Thành tiền vốn    = Vốn trước BH + Chi phí bảo hành
Đơn giá vốn       = Thành tiền vốn / Số lượng

// Giá bán — 2 cách:
//   A) Theo gross margin:  Thành tiền bán = Thành tiền vốn / (1 − gross%/100)
//   B) Nhập giá bán tay:   Thành tiền bán = Đơn giá bán × Số lượng
Lợi nhuận         = Thành tiền bán − Thành tiền vốn
Tỷ suất lợi nhuận = Lợi nhuận / Thành tiền bán × 100        // gross, tính trên GIÁ BÁN
```

**Kiểm chứng bằng số thật (máy cắt gáy sách, SL=1, chưa có %BH):**
- (8.500 + 500) × 4.100 + 3.000.000 = **39.900.000** = Thành tiền vốn ✓
- Giá bán 58.000.000 → Lợi nhuận = 58.000.000 − 39.900.000 = **18.100.000** ✓
- Tỷ suất = 18.100.000 / 58.000.000 = **31,21%** ✓

**Kiểm chứng dòng "Công thức" (ABC):** 220.000 × 4.000 + 50.000.000 = 930.000.000 vốn; giá bán 1.240.000.000; tỷ suất = 310.000.000/1.240.000.000 = **25%** ✓ (đúng ý khách "gross 20%/25% ra giá bán" → **giá bán = vốn / (1 − gross%)**).

### 10.3 Hai chế độ (khách yêu cầu rõ)

**Chế độ A — Bảng nhập liệu** (giống file Excel của khách): nhiều dòng sản phẩm, có dòng Tổng cộng cuối.
Cột mỗi dòng: `STT | Khách hàng/Sản phẩm | Model | Dài | Rộng | Cao | Thể tích(m³) | K.Lượng(kg) | Số lượng | Đơn giá NCC(RMB) | Thành tiền NCC(RMB) | Tỷ giá | VC-TQ(RMB) | VC-VN(VNĐ) | %Bảo hành | Đơn giá vốn(VNĐ) | Thành tiền vốn(VNĐ) | Đơn giá bán(VNĐ) | Thành tiền bán(VNĐ) | Tỷ suất LN | Lợi nhuận`
→ Các cột nền trắng (Thể tích, Thành tiền NCC, VC-VN, vốn, tỷ suất, lợi nhuận) **tự tính**, không cho gõ. Cột nhập tay: kích thước, KL, SL, giá NCC, tỷ giá, VC-TQ, %BH, và (giá bán tay HOẶC gross).
→ Nút: + Thêm dòng, xóa dòng, Lưu, Xuất PDF/DOCX (dùng lại cơ chế Tab 1), (Xuất Excel để sau).

**Chế độ B — Tính nhanh** (khách gọi là "chatbot ra tính nhanh"): 1 panel gọn, nhập tối thiểu → ra ngay kết quả.
- Ô nhập nhanh kích thước: cho gõ `5500x2000x2800` (tự tách D×R×C), + Giá NCC (RMB) + Số lượng.
- Các thông số còn lại (tỷ giá, đơn giá VC-VN, VC-TQ, %BH, gross) lấy từ **cấu hình mặc định** (mục 10.4), hiện nhỏ bên dưới, cho sửa nhanh.
- Kết quả hiện tức thì: Thể tích m³, VC-VN, Thành tiền vốn, Giá bán, Lợi nhuận, Tỷ suất.
- Ví dụ máy DW-850S 5500×2000×2800 → 30,8 m³ → VC-VN ≈ 30.800.000đ (ở mức 1tr/m³).

> ⚠️ Ghi chú về "chatbot": chatbot ngôn ngữ tự nhiên thật cần API LLM (Gemini/Claude), không chạy được trong HTML offline. Ở demo này **Chế độ B là form tính nhanh + tự tách chuỗi kích thước** — đủ nhanh & miễn phí. Đường nâng cấp sau (khi tích hợp hệ thống lớn / NEXA): nối Gemini để hỏi bằng câu tự nhiên. Code Chế độ B tách riêng hàm `tinhNhanh(input)` để sau dễ thay nguồn nhập bằng LLM.

### 10.4 Cấu hình mặc định (localStorage `cauHinhVanChuyen`)
```js
const cauHinh_default = {
  donGiaVCVN: 1000000,   // đ/m³ (ship TQ→VN)
  tyGia: 4100,           // RMB→VND, cho sửa mỗi dòng nhưng mặc định lấy đây
  grossMacDinh: 25,      // %
  baoHanhMacDinh: 0      // % dự phòng bảo hành
};
```
Có khu vực "Cài đặt" cho sửa & lưu. Định dạng số vẫn dùng `Intl.NumberFormat('vi-VN')`.

### 10.5 Dùng chung
Chung style, chung `docSoBangChu` (nếu cần bằng chữ), chung localStorage với Tab 1. Tách module JS rõ ràng để sau nhúng vào hệ thống quản lý.

---

## 11. Thứ tự thực hiện đề xuất cho Claude Code

1. Đọc 2 file `.docx` → trích wording → tạo 2 template chuỗi HTML có placeholder.
2. Dựng khung HTML: 3 tab, layout 2 cột Tab 1.
3. Form + binding real-time → render preview.
4. Logic tính tiền + `docSoBangChu` (test 2 giá trị mục 5).
5. Bên A default + Tab 3 lưu localStorage.
6. Lưu nháp + Danh sách HĐ.
7. Print CSS A4 → nút Xuất PDF.
8. html-docx-js → nút Xuất DOCX.
9. Khung Tab 2 (placeholder).
10. Test in thử PDF + mở file DOCX bằng Word kiểm tra khổ A4, bảng, font, dấu tiếng Việt.

---

## 12. Lưu ý quan trọng
- Toàn bộ tiếng Việt có dấu — đảm bảo `<meta charset="utf-8">`.
- Số tiền luôn format `Intl.NumberFormat('vi-VN')`.
- Không để mất/đổi wording pháp lý của template gốc.
- Code tách hàm rõ ràng, comment tiếng Việt, để dễ tích hợp vào hệ thống lớn sau này.
- Ưu tiên **1 file `index.html`** chạy được ngay bằng cách mở trong trình duyệt (double-click), không cần server.
