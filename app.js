/* ============================================================================
   Công cụ soạn thảo hợp đồng tự động — Kinson (Bên A cố định, bên bán)
   Stack: HTML/CSS/JS thuần, không framework. Lưu localStorage.
   Cấu trúc code (tách hàm rõ ràng để sau tích hợp hệ thống lớn):
     1. Tiện ích:  fmt(), parseNum(), docSoBangChu()
     2. Dữ liệu:   benA (cố định), state (hợp đồng hiện tại), đợt mặc định
     3. Tính toán: tinhToan()
     4. Render:    renderParties/GoodsTable/Dot + renderDaiTra/renderChiTiet
     5. Form <-> state: docFormVaoState(), veLaiForm(), capNhat()
     6. Lưu nháp / danh sách / load / xóa
     7. Xuất PDF (print), Xuất DOCX (html-docx-js)
     8. Cài đặt Bên A (tab 3), điều hướng tab
   ========================================================================== */

'use strict';

/* ============================ 1. TIỆN ÍCH ============================ */

// Định dạng số kiểu VN: 1790000000 -> "1.790.000.000"
function fmt(n) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0));
}

// Đọc chuỗi input thành số (bỏ dấu chấm/phẩy/khoảng trắng người dùng gõ)
function parseNum(v) {
  if (typeof v === 'number') return v;
  return Number(String(v || '').replace(/[^\d.-]/g, '').replace(/\.(?=\d{3}\b)/g, '')) || 0;
}

// Escape để chèn giá trị người dùng vào HTML preview an toàn
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* Đọc số tiền ra chữ tiếng Việt — bản BẮT BUỘC theo spec.
   Đã kiểm thử: 1933200000 -> "Một tỷ chín trăm ba mươi ba triệu hai trăm nghìn đồng./."
                1749600000 -> "Một tỷ bảy trăm bốn mươi chín triệu sáu trăm nghìn đồng./." */
function docSoBangChu(soTien) {
  soTien = Math.round(Number(soTien) || 0);
  if (soTien === 0) return "Không đồng./.";

  const chuSo = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
  const hangLon = ['', ' nghìn', ' triệu', ' tỷ'];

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

  const nhom = [];
  let n = soTien;
  while (n > 0) { nhom.unshift(n % 1000); n = Math.floor(n / 1000); }

  let ket = '';
  const soNhom = nhom.length;
  for (let i = 0; i < soNhom; i++) {
    const num = nhom[i];
    const viTriHang = soNhom - 1 - i; // 0=đơn vị,1=nghìn,2=triệu,3=tỷ...
    if (num === 0) continue;
    const coDauNhom = (ket !== '');
    ket += (ket ? ' ' : '') + docNhom(num, coDauNhom) + hangLon[viTriHang % 4]
         + (viTriHang >= 4 ? ' tỷ'.repeat(Math.floor(viTriHang / 4)) : '');
  }

  ket = ket.trim();
  ket = ket.charAt(0).toUpperCase() + ket.slice(1);
  return ket + ' đồng./.';
}

/* ============================ 2. DỮ LIỆU ============================ */

const LS_BENA = 'benA';
const LS_DS   = 'danhSachHopDong';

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

// Bên A hiện dùng (load từ localStorage nếu có)
let benA = layBenA();
function layBenA() {
  try {
    const s = localStorage.getItem(LS_BENA);
    return s ? Object.assign({}, benA_default, JSON.parse(s)) : Object.assign({}, benA_default);
  } catch (e) { return Object.assign({}, benA_default); }
}

// Đợt thanh toán mặc định theo loại HĐ (câu chữ điều kiện lấy từ 2 file gốc)
function dotMacDinh(loai) {
  if (loai === 'chiTiet') {
    return [
      { phanTram: 40, moTa: "Tạm ứng, trong 01–05 ngày sau khi ký hợp đồng hoặc ký xác nhận đặt hàng và Bên A cung cấp cho Bên B chứng thư bảo lãnh tạm ứng tương đương giá trị tạm ứng do Ngân hàng TMCP Quân đội (MB Bank) phát hành." },
      { phanTram: 70, moTa: "(Khấu trừ 40% giá trị tạm ứng). Trong 01–05 ngày tính từ khi Bên A hoàn tất bàn giao máy móc thiết bị đến địa điểm của Bên B." },
      { phanTram: 20, moTa: "Trong 01–05 ngày tính từ khi Bên A hoàn thành lắp đặt và chạy thử thiết bị tại xưởng Bên B, kèm Biên bản xác nhận chạy thử đạt yêu cầu kỹ thuật do hai bên cùng ký." },
      { phanTram: 7,  moTa: "Quyết toán. Trong 01–05 ngày tính từ khi thiết bị được nghiệm thu đạt tiêu chuẩn kỹ thuật và sản xuất ra sản phẩm đúng mẫu cam kết tại Phụ lục II." },
      { phanTram: 3,  moTa: "Thanh toán nốt sau khi hết thời gian bảo hành; được khấu trừ nếu Bên A không bảo đảm xử lý sự cố máy móc, kỹ thuật theo thỏa thuận." }
    ];
  }
  // Đại trà (4 đợt)
  return [
    { phanTram: 40, moTa: "trong vòng 01–05 ngày sau khi ký hợp đồng." },
    { phanTram: 40, moTa: "trong vòng 01–03 ngày tính từ ngày ký biên bản bàn giao thiết bị. Ngay sau khi Bên B hoàn tất thanh toán đầy đủ số tiền của Đợt 2, Bên A có trách nhiệm xuất hóa đơn tài chính VAT hợp lệ cho toàn bộ giá trị hợp đồng cho Bên B." },
    { phanTram: 17, moTa: "trong vòng 30 ngày tính từ ngày ký biên bản nghiệm thu." },
    { phanTram: 3,  moTa: "sau 12 tháng kể từ ngày ký biên bản nghiệm thu (Hết thời gian bảo hành chung)." }
  ];
}

// Hàng hóa mẫu theo loại HĐ
function hangHoaMacDinh(loai) {
  if (loai === 'chiTiet') {
    return [
      { ten: "Máy định hình cốc Servo DWKJ-850S", dvt: "Chiếc", soLuong: 1, donGia: 1300000000 },
      { ten: "Máy làm lạnh nước (Chiller) 10HP", dvt: "Chiếc", soLuong: 1, donGia: 58000000 },
      { ten: "Tay gắp cốc tự động", dvt: "Chiếc", soLuong: 1, donGia: 262000000 }
    ];
  }
  return [
    { ten: "Máy định hình nhựa 3 trạm dùng điện đặt cố định, hiệu DIWEI, dùng điện 380V-50kW, model DWKJ-6530, mới 100%", dvt: "Chiếc", soLuong: 1, donGia: 1790000000 }
  ];
}

// State hợp đồng hiện tại
let state = trangThaiMoi('daiTra');
function trangThaiMoi(loai) {
  const laDaiTra = loai !== 'chiTiet';
  return {
    id: null,
    loai: loai,
    soHopDong: laDaiTra ? "201225/HĐMB/KS-GP" : "03/2025/HĐKT/KS-ĐP",
    ngay: laDaiTra ? "20" : "01",
    thang: laDaiTra ? "12" : "11",
    nam: "2025",
    diaDiemKy: laDaiTra ? "văn phòng Công Ty TNHH TM Dịch Vụ Kinson" : "văn phòng Công Ty CP SX CN Đông Phương",
    benB: {
      tenCty: laDaiTra ? "CÔNG TY CỔ PHẦN CÔNG NGHỆ GREEN PLASTIC" : "CÔNG TY CP SX CN ĐÔNG PHƯƠNG",
      diaChi: laDaiTra ? "Tổ 8 đường Ga Đông Anh, Xã Thư Lâm, Thành phố Hà Nội, Việt Nam" : "Tầng 1, Lô TM1, Đường Nguyễn Tri Phương, Phường Cẩm Thành, Tỉnh Quảng Ngãi, Việt Nam",
      daiDien: laDaiTra ? "Ông Nguyễn Đức Kiên" : "Ông Phạm Văn Hải",
      chucVu: laDaiTra ? "Giám đốc" : "Tổng Giám đốc",
      mst: laDaiTra ? "0107637553" : "4300870178",
      dienThoai: laDaiTra ? "0976195626" : "0766.81.3939",
      taiKhoan: "",
      nganHang: ""
    },
    hangHoa: hangHoaMacDinh(loai),
    thueSuat: 8,
    cacDot: dotMacDinh(loai),
    kemPhuLuc: true,
    phuLucI: "",
    phuLucII: "",
    xemTachTrang: true,   // hiển thị ranh giới trang A4 trên preview
    danhSoTrang: false    // đánh số trang (footer DOCX + gợi ý PDF)
  };
}

/* ============================ 3. TÍNH TOÁN ============================ */

function tinhToan(s) {
  const rows = s.hangHoa.map(h => {
    const thanhTien = (Number(h.soLuong) || 0) * (Number(h.donGia) || 0);
    return { thanhTien };
  });
  const tongTruocThue = rows.reduce((a, r) => a + r.thanhTien, 0);
  const tienThue = Math.round(tongTruocThue * (Number(s.thueSuat) || 0) / 100);
  const tongThanhToan = tongTruocThue + tienThue;
  return {
    rows,
    tongTruocThue,
    tienThue,
    tongThanhToan,
    bangChu: docSoBangChu(tongThanhToan),
    tienDot: s.cacDot.map(d => Math.round(tongThanhToan * (Number(d.phanTram) || 0) / 100))
  };
}

/* ============================ 4. RENDER PREVIEW ============================ */

// Khối thông tin hai bên (dùng chung 2 mẫu)
function renderParties(nhanBenA, nhanBenB, b) {
  const tk = (o) => o.taiKhoan
    ? `<p>Tài khoản: ${esc(o.taiKhoan)}${o.nganHang ? ' – tại ' + esc(o.nganHang) : ''}</p>` : '';
  return `
    <p><b>${nhanBenA}: ${esc(benA.tenCty)}</b></p>
    <p>Địa chỉ: ${esc(benA.diaChi)}</p>
    <p>Đại diện: <b>${esc(benA.daiDien)}</b> &nbsp; Chức vụ: ${esc(benA.chucVu)}</p>
    <p>Mã số thuế: ${esc(benA.mst)} &nbsp; Điện thoại: ${esc(benA.dienThoai)}</p>
    ${tk(benA)}
    <p style="margin-top:8px"><b>${nhanBenB}: ${esc(b.tenCty)}</b></p>
    <p>Địa chỉ: ${esc(b.diaChi)}</p>
    <p>Đại diện: <b>${esc(b.daiDien)}</b> &nbsp; Chức vụ: ${esc(b.chucVu)}</p>
    <p>Mã số thuế: ${esc(b.mst)} &nbsp; Điện thoại: ${esc(b.dienThoai)}</p>
    ${tk(b)}
  `;
}

// Bảng hàng hóa + 3 dòng tổng. coDVT=true cho mẫu chi tiết.
function renderGoodsTable(s, c, coDVT) {
  const spanLabel = coDVT ? 5 : 4; // số cột trước cột "Thành tiền"
  const head = coDVT
    ? `<tr><th>TT</th><th>Tên hàng hóa, dịch vụ</th><th>ĐVT</th><th>Số lượng</th><th>Đơn giá (VNĐ)</th><th>Thành tiền (VNĐ)</th></tr>`
    : `<tr><th>STT</th><th>Tên sản phẩm</th><th>Số lượng</th><th>Đơn giá (VNĐ)</th><th>Thành tiền (VNĐ)</th></tr>`;

  const body = s.hangHoa.map((h, i) => {
    const tt = c.rows[i].thanhTien;
    const dvtCell = coDVT ? `<td class="ctr">${esc(h.dvt)}</td>` : '';
    return `<tr>
      <td class="ctr">${i + 1}</td>
      <td>${esc(h.ten)}</td>
      ${dvtCell}
      <td class="ctr">${esc(h.soLuong)}</td>
      <td class="num">${fmt(h.donGia)}</td>
      <td class="num">${fmt(tt)}</td>
    </tr>`;
  }).join('');

  const nhanTruoc = coDVT ? 'Tổng giá trị chưa thuế' : 'Tổng tiền trước thuế GTGT';
  const nhanThue  = `Thuế GTGT (VAT ${esc(s.thueSuat)}%)`;
  const nhanTong  = coDVT ? 'Tổng giá trị (đã bao gồm thuế)' : 'TỔNG GIÁ TRỊ THANH TOÁN';

  const tong = `
    <tr><td class="num" colspan="${spanLabel}"><b>${nhanTruoc}</b></td><td class="num"><b>${fmt(c.tongTruocThue)}</b></td></tr>
    <tr><td class="num" colspan="${spanLabel}"><b>${nhanThue}</b></td><td class="num"><b>${fmt(c.tienThue)}</b></td></tr>
    <tr><td class="num" colspan="${spanLabel}"><b>${nhanTong}</b></td><td class="num"><b>${fmt(c.tongThanhToan)}</b></td></tr>
  `;
  return `<table class="hh"><thead>${head}</thead><tbody>${body}${tong}</tbody></table>
          <p><b>Bằng chữ:</b> <i>${esc(c.bangChu)}</i></p>`;
}

// Danh sách đợt thanh toán. nhanGiaTri: "giá trị hợp đồng" | "giá trị đơn hàng"
function renderDot(s, c, nhanGiaTri) {
  return s.cacDot.map((d, i) => {
    return `<p>- <b>Đợt ${i + 1}:</b> Thanh toán ${esc(d.phanTram)}% ${nhanGiaTri} (tương đương: ${fmt(c.tienDot[i])} VNĐ) ${esc(d.moTa)}</p>`;
  }).join('');
}

// Khối phụ lục contenteditable (chỉ mẫu chi tiết). Giữ nội dung người dùng đã dán.
function renderPhuLuc(s) {
  if (!s.kemPhuLuc) return '';
  return `
    <h2 class="trang-moi">PHỤ LỤC I</h2>
    <p class="center"><b>DANH MỤC THIẾT BỊ, THÔNG SỐ KỸ THUẬT VÀ TÀI LIỆU KỸ THUẬT</b></p>
    <div class="phuluc-edit" contenteditable="true" data-pl="I">${s.phuLucI || ''}</div>
    <h2 class="trang-moi">PHỤ LỤC II</h2>
    <p class="center"><b>MẪU SẢN PHẨM VÀ THÔNG SỐ KỸ THUẬT</b></p>
    <div class="phuluc-edit" contenteditable="true" data-pl="II">${s.phuLucII || ''}</div>
  `;
}

// ---- Mẫu ĐẠI TRÀ: HỢP ĐỒNG MUA BÁN, 8 điều ----
function renderDaiTra(s, c) {
  return `
    <p class="center">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
    <p class="center"><b>Độc lập - Tự do - Hạnh phúc</b></p>
    <p class="center">----------o0o----------</p>
    <h1>HỢP ĐỒNG MUA BÁN</h1>
    <p class="center">Số ${esc(s.soHopDong)}</p>
    <p>- Căn cứ Bộ luật Dân sự số 91/2015/QH13 và các văn bản pháp luật liên quan.</p>
    <p>- Căn cứ Luật Thương mại số 36/2005/QH11 và các văn bản pháp luật liên quan.</p>
    <p>- Căn cứ nhu cầu và khả năng của các bên.</p>
    <p>Hôm nay, ngày ${esc(s.ngay)} tháng ${esc(s.thang)} năm ${esc(s.nam)} tại ${esc(s.diaDiemKy)},</p>
    <p>Chúng tôi gồm:</p>
    ${renderParties('BÊN BÁN (BÊN A)', 'BÊN MUA (BÊN B)', s.benB)}

    <p style="margin-top:8px">Hai bên thống nhất ký hợp đồng với các điều khoản sau:</p>

    <p class="dieu">ĐIỀU 1: ĐỐI TƯỢNG HỢP ĐỒNG</p>
    <p>Bên A đồng ý bán và Bên B đồng ý mua hệ thống máy định hình nhựa với thông số như sau:</p>
    ${renderGoodsTable(s, c, false)}
    <p>- Thuế giá trị gia tăng sẽ được áp dụng theo quy định và chính sách của Nhà nước ở từng thời điểm xuất hóa đơn. Trường hợp thuế giá trị gia tăng được điều chỉnh thì giá trị Hợp đồng sẽ được điều chỉnh tương ứng mà không phải ký Phụ lục hợp đồng.</p>
    <p>- Đơn giá trên đã bao gồm trọn gói: chi phí máy móc, thiết bị; chi phí vận chuyển; chi phí lắp ráp, chạy thử; chi phí hướng dẫn vận hành và các vấn đề khác có liên quan đến hoạt động của máy móc cho đến khi hoàn thiện.</p>

    <p class="dieu">ĐIỀU 2: THỜI GIAN, ĐỊA ĐIỂM VÀ PHƯƠNG THỨC GIAO HÀNG</p>
    <p>1. Thời gian giao hàng: Từ 50 - 60 ngày (không bao gồm ngày nghỉ và lễ) kể từ ngày Bên A nhận được tiền thanh toán Đợt 1 và nhận được mẫu yêu cầu từ Bên B (nếu có).</p>
    <p>2. Địa điểm và phương thức giao hàng:</p>
    <p>Hàng hóa sẽ được bàn giao và lắp đặt tại địa chỉ: ${esc(s.benB.tenCty)} - ${esc(s.benB.diaChi)}</p>

    <p class="dieu">ĐIỀU 3: PHƯƠNG THỨC THANH TOÁN</p>
    <p>Bên B thanh toán cho Bên A bằng hình thức chuyển khoản qua ngân hàng theo ${s.cacDot.length < 10 ? '0' + s.cacDot.length : s.cacDot.length} đợt:</p>
    ${renderDot(s, c, 'giá trị hợp đồng')}

    <p class="dieu">ĐIỀU 4: KIỂM TRA VÀ NGHIỆM THU</p>
    <p>- Kiểm tra: Khi nhận hàng, Bên B cử người đại diện kiểm tra toàn bộ sản phẩm. Nếu có sai khác phải lập biên bản ngay tại thời điểm giao hàng.</p>
    <p>- Nghiệm thu: Sau khi lắp đặt hoàn chỉnh và vận hành thử nghiệm đạt yêu cầu, hai bên tiến hành ký biên bản nghiệm thu để xác nhận hoàn tất quá trình bán hàng.</p>

    <p class="dieu">ĐIỀU 5: BẢO HÀNH VÀ HẬU MÃI</p>
    <p>1. Bảo hành chung: Thời gian bảo hành chung: 12 tháng kể từ ngày ký biên bản nghiệm thu cho toàn bộ máy móc và các chi tiết kỹ thuật.</p>
    <p>2. Bảo hành đặc biệt: Riêng đối với Động cơ Servo của máy, Bên A cam kết bảo hành trong thời gian 24 tháng kể từ ngày nghiệm thu.</p>
    <p>3. Điều kiện bảo hành: Bảo hành các lỗi do nhà sản xuất. Không bảo hành các linh kiện hao mòn tự nhiên hoặc lỗi do vận hành sai quy trình của Bên B.</p>
    <p>4. Phương thức hỗ trợ: Hỗ trợ kỹ thuật gián tiếp qua điện thoại. Nếu không khắc phục được, Bên A sẽ cử cán bộ kỹ thuật đến tận nơi hoặc vận chuyển thiết bị về công ty để xử lý. Thời gian xử lí tối đa trong vòng 3 ngày.</p>
    <p>5. Hậu mãi sau bảo hành: Hỗ trợ kỹ thuật trọn đời. Sau thời gian bảo hành, nếu Bên B yêu cầu kỹ thuật tại chỗ, Bên B phải thanh toán chi phí công tác (500.000 VNĐ/ngày) cộng với phí ăn ở, đi lại.</p>

    <p class="dieu">ĐIỀU 6: QUYỀN VÀ NGHĨA VỤ CỦA CÁC BÊN</p>
    <p>- Bên A: Đảm bảo cung cấp hàng đúng chủng loại, chất lượng. Có quyền tạm dừng bàn giao nếu Bên B vi phạm thời hạn thanh toán.</p>
    <p>- Bên B: Chuẩn bị hạ tầng (điện áp 3 pha, khí nén, mặt bằng...) sẵn sàng trước khi máy về để việc lắp đặt không bị gián đoạn.</p>

    <p class="dieu">ĐIỀU 7: PHẠT VÀ BỒI THƯỜNG VI PHẠM HỢP ĐỒNG</p>
    <p>- Bên A có trách nhiệm cung cấp đầy đủ số lượng hàng hóa theo đúng thời gian trong hợp đồng, nếu chậm Bên A phải trả cho Bên B 0,1% giá trị hợp đồng cho mỗi ngày chậm trong 07 ngày đầu tiên, quá 07 ngày mức phạt sẽ là 0,5% giá trị hợp đồng cho mỗi ngày chậm. Tổng số tiền phạt không quá 5% giá trị hợp đồng. Bên B sẽ khấu trừ tiền bồi thường vào khoản thanh toán đến hạn của Bên A.</p>
    <p>- Trường hợp Bên A giao hàng chậm quá 10 ngày, Bên B có quyền đơn phương chấm dứt thực hiện hợp đồng mà không bị xem là vi phạm hợp đồng và Bên A phải thanh toán cho Bên B:</p>
    <p style="padding-left:16px">+ Toàn bộ số tiền Bên B đã tạm ứng thanh toán cho Bên A;</p>
    <p style="padding-left:16px">+ Toàn bộ thiệt hại phát sinh do lỗi của Bên A gây ra;</p>
    <p>- Trường hợp Bên B chậm thanh toán tiền hàng thì Bên B phải chịu phạt vi phạm hợp đồng ở mức 0,5% cho mỗi ngày chậm thanh toán nhưng tổng số tiền phạt không vượt quá 5% giá trị hợp đồng. Nếu thời gian chậm thanh toán quá 20 ngày thì Bên A có quyền thu hồi máy móc và được sở hữu toàn bộ khoản tiền Bên B đã thanh toán.</p>

    <p class="dieu">ĐIỀU 8: ĐIỀU KHOẢN CHUNG</p>
    <p>- Quyền sở hữu hàng hóa chỉ được chuyển giao chính thức từ Bên A sang Bên B sau khi Bên B đã hoàn tất thanh toán Đợt 2 theo đúng quy định tại Điều 3.</p>
    <p>- Hợp đồng có hiệu lực từ ngày ký. Mọi thay đổi bổ sung phải được lập thành văn bản và có sự đồng ý của hai bên.</p>
    <p>- Trường hợp tranh chấp, hai bên ưu tiên thương lượng trên tinh thần hợp tác. Nếu không thể thỏa thuận, vụ việc sẽ được đưa ra Tòa án có thẩm quyền tại Hà Nội giải quyết.</p>
    <p>- Hợp đồng lập thành 04 bản, mỗi bên giữ 02 bản có giá trị pháp lý như nhau.</p>

    ${renderChuKy(s)}
  `;
}

// ---- Mẫu CHI TIẾT: HỢP ĐỒNG KINH TẾ, 10 điều + Phụ lục ----
function renderChiTiet(s, c) {
  return `
    <p class="center">CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
    <p class="center"><b>Độc lập - Tự do - Hạnh phúc</b></p>
    <p class="right"><i>${esc(s.diaDiemKy && s.diaDiemKy.indexOf('văn phòng') === 0 ? '' : '')}Ngày ${esc(s.ngay)} tháng ${esc(s.thang)} năm ${esc(s.nam)}</i></p>
    <h1>HỢP ĐỒNG KINH TẾ</h1>
    <p class="center">Số: ${esc(s.soHopDong)}</p>
    <p class="center">GIỮA</p>
    <p class="center"><b>${esc(benA.tenCty)}</b></p>
    <p class="center">VỚI</p>
    <p class="center"><b>${esc(s.benB.tenCty)}</b></p>

    <p class="dieu">PHẦN 1 - CÁC CĂN CỨ KÝ KẾT HỢP ĐỒNG</p>
    <p>Căn cứ Bộ luật Dân sự số 91/2015/QH13 và các văn bản pháp luật liên quan.</p>
    <p>Căn cứ Luật Thương mại số 36/2005/QH11 và các văn bản pháp luật liên quan.</p>
    <p>Căn cứ nhu cầu và khả năng của các bên.</p>

    <p class="dieu">PHẦN 2 - CÁC ĐIỀU KHOẢN VÀ ĐIỀU KIỆN CỦA HỢP ĐỒNG</p>
    <p>Hôm nay, ngày ${esc(s.ngay)} tháng ${esc(s.thang)} năm ${esc(s.nam)} tại ${esc(s.diaDiemKy)},</p>
    <p>Chúng tôi gồm:</p>
    ${renderParties('BÊN BÁN (BÊN A)', 'BÊN MUA (BÊN B)', s.benB)}

    <p style="margin-top:8px">Hai bên thống nhất ký hợp đồng với các điều khoản sau:</p>

    <p class="dieu">Điều 1: Đối tượng hợp đồng</p>
    <p>Bên mua đồng ý mua và bên bán đồng ý bán hàng hóa với các thông tin chi tiết sau:</p>
    ${renderGoodsTable(s, c, true)}
    <p>Đính kèm thông số kỹ thuật từng hạng mục tại Phụ lục I của hợp đồng này. Giá trị trên đã bao gồm: Thuế GTGT theo quy định của Nhà nước; chi phí vận chuyển hàng hóa đến địa điểm của Bên B; chi phí bốc dỡ, lắp đặt, hiệu chỉnh, hướng dẫn vận hành; chi phí ăn ở, đi lại của đội ngũ kỹ thuật Bên A trong thời gian thực hiện hợp đồng.</p>
    <p>Chứng từ kèm theo khi giao hàng: Hóa đơn chuyển đổi từ hóa đơn điện tử có chữ ký và đóng dấu của 02 bên; Biên bản bàn giao thiết bị hoặc Phiếu xuất kho; CO/CQ/chứng nhận, Hướng dẫn sử dụng/thông số kỹ thuật, Ngày tháng sản xuất.</p>

    <p class="dieu">Điều 2: Yêu cầu kỹ thuật đối với máy móc thiết bị và nghiệm thu, bàn giao</p>
    <p>Toàn bộ máy móc, thiết bị là sản phẩm mới 100%, chưa qua sử dụng, nguyên đai nguyên kiện từ nhà sản xuất. Các thiết bị phải thuộc phiên bản hiện hành mới nhất, còn được sản xuất và phân phối chính thức, không thuộc phiên bản cũ đã lỗi thời, ngừng sản xuất hoặc không còn được hãng hỗ trợ kỹ thuật.</p>
    <p>Thông số theo đúng thông số kỹ thuật chung mà Bên A cam kết tại Phụ lục I của Hợp đồng và là căn cứ bắt buộc để nghiệm thu. Trường hợp Bên A không cung cấp đủ hồ sơ kỹ thuật trước thời điểm giao hàng, Bên B có quyền tạm ngừng thanh toán cho đến khi nhận đủ tài liệu gồm: bản vẽ, sơ đồ điện – khí, thông số kỹ thuật PLC, bảng thông số vận hành chuẩn và danh mục linh kiện kèm hãng sản xuất.</p>
    <p>Thiết bị phải bảo đảm các điều kiện vận hành an toàn: có nút dừng khẩn cấp, hệ thống che chắn, cách điện, chống rò điện... phù hợp quy định về an toàn máy móc công nghiệp tại Việt Nam. Bên A phải bố trí đội kỹ thuật tối thiểu 01 kỹ sư cơ khí và 01 kỹ sư điện tự động hóa có kinh nghiệm ≥5 năm; lắp đặt, hiệu chỉnh, chạy thử tại xưởng Bên B, bảo đảm máy hoạt động ổn định liên tục ít nhất 24 giờ, sau đó hai bên lập biên bản nghiệm thu kỹ thuật.</p>
    <p>Việc đánh giá sản phẩm lỗi hoặc không đúng mẫu sẽ dựa trên so sánh với mẫu sản phẩm chuẩn tại Phụ lục II đã được hai bên ký xác nhận. Sau khi Bên A hoàn thành chạy thử, Bên B có tối thiểu 05 (năm) ngày làm việc để kiểm tra; Bên A chỉ được xem là hoàn thành nghĩa vụ sau khi hai bên ký Biên bản nghiệm thu đạt yêu cầu kỹ thuật có xác nhận của Bên B.</p>

    <p class="dieu">Điều 3: Yêu cầu về chất lượng và tính năng thiết bị</p>
    <p>Bên A cam kết các thiết bị cung cấp cho Bên B phải sản xuất ra sản phẩm có kiểu dáng, kích thước, trọng lượng, chất lượng và hình thức hoàn toàn phù hợp với mẫu sản phẩm đã được hai bên xác nhận, đính kèm tại Phụ lục II và là cơ sở để kiểm tra, nghiệm thu thiết bị sau khi lắp đặt và chạy thử.</p>
    <p>Nếu sản phẩm đầu ra không đạt tiêu chuẩn như mẫu, Bên B có quyền từ chối nghiệm thu, yêu cầu Bên A hiệu chỉnh, thay thế hoặc khắc phục thiết bị. Bên A có quyền khắc phục lỗi tối đa 02 lần trong thời hạn 30 ngày; sau 2 lần không đạt, Bên B có quyền đơn phương chấm dứt hợp đồng, Bên A hoàn trả toàn bộ số tiền đã nhận và bồi thường thiệt hại thực tế phát sinh.</p>
    <p>Trường hợp sản phẩm đầu ra không đạt do lỗi vận hành, môi trường không phù hợp hoặc đấu nối sai quy chuẩn, hai bên xác minh nguyên nhân bằng biên bản; nếu không phải lỗi thiết bị, Bên A không phải chịu trách nhiệm.</p>

    <p class="dieu">Điều 4: Phương thức thanh toán</p>
    <p>Bên B thanh toán chuyển khoản bằng Việt Nam Đồng (VNĐ) với ${s.cacDot.length} đợt:</p>
    ${renderDot(s, c, 'giá trị đơn hàng')}
    <p>Bên B thanh toán cho Bên A theo thông tin: Số tài khoản ${esc(benA.taiKhoan)} – ${esc(benA.nganHang)} – Chủ tài khoản: ${esc(benA.tenCty)}.</p>

    <p class="dieu">Điều 5: Địa điểm, thời gian và phương thức giao nhận</p>
    <p>Địa điểm giao hàng: theo thỏa thuận của hai bên, tại địa điểm của Bên B. Toàn bộ hàng hóa phải được nhập khẩu vào Việt Nam theo hình thức chính ngạch bằng đường bộ hoặc đường biển và vận chuyển bằng đường bộ đến địa điểm cuối cùng.</p>
    <p>Phương thức đóng gói: Máy kích thước lớn đóng gói trên bệ sắt hoặc khung thép có chân đế, cố định trong container; máy nhỏ đóng trong thùng gỗ hoặc khung gỗ, bọc chống ẩm, chống rung. Bên A chịu hoàn toàn trách nhiệm nếu xảy ra hư hỏng do vận chuyển, kể cả khi thuê đơn vị vận chuyển thứ ba.</p>
    <p>Thời hạn giao hàng: Giao hàng trong vòng tối đa 90 (chín mươi) ngày kể từ ngày ký kết hợp đồng. Trường hợp Bên A không giao hàng đúng thời hạn, Bên A chịu phạt chậm tiến độ tương đương 0.03% giá trị phần hàng hóa chậm/ngày, tối đa không vượt quá 5% tổng giá trị hợp đồng.</p>
    <p>Bên A hướng dẫn sử dụng và bàn giao quy trình vận hành trực tiếp cho Bên B trong thời gian 7 ngày kể từ ngày hoàn thành lắp đặt và chạy thử.</p>

    <p class="dieu">Điều 6: Các yêu cầu khác</p>
    <p>Mỗi đợt thanh toán nêu tại Điều 4 phải kèm theo các chứng từ/hồ sơ tương ứng: chứng thư bảo lãnh tạm ứng (Đợt 1); biên bản giao nhận thiết bị và hóa đơn (Đợt 2); biên bản lắp đặt, chạy thử (Đợt 3); biên bản nghiệm thu đạt tiêu chuẩn và sản phẩm đúng mẫu (Đợt 4); đề nghị thanh toán sau khi hết bảo hành (Đợt 5).</p>

    <p class="dieu">Điều 7: Trách nhiệm của các bên</p>
    <p>1. Bên B: Hoàn thiện cơ sở hạ tầng (mặt bằng, điện, nước, khí nén...) để không làm chậm quá trình lắp máy; phối hợp kiểm tra, chạy thử, nghiệm thu; thanh toán đầy đủ, đúng hạn theo Điều 4.</p>
    <p>2. Bên A: Cung cấp hàng hóa mới 100%, đúng chủng loại, tiêu chuẩn kỹ thuật như Điều 1, 2, 3 kèm Phụ lục I, II; cung cấp chứng từ kỹ thuật, catalogue, CO/CQ; giao hàng đúng thời hạn; cùng Bên B ký biên bản nghiệm thu, bàn giao; cung cấp Key/mật khẩu/mã kích hoạt sau khi hết bảo hành và Bên B hoàn thành thanh toán toàn bộ; không can thiệp trái phép làm gián đoạn vận hành.</p>

    <p class="dieu">Điều 8: Bảo hành</p>
    <p>Bên A bảo hành toàn bộ thiết bị miễn phí trong thời gian 12 tháng kể từ ngày ký biên bản nghiệm thu bàn giao. Khi phát sinh sự cố, Bên A hỗ trợ kỹ thuật từ xa trong vòng tối đa 24 giờ; nếu lỗi do thiết bị/linh kiện/lắp đặt của Bên A thì cử kỹ thuật viên đến trực tiếp xử lý. Không bảo hành các lỗi do Bên B gây ra, sử dụng sai hướng dẫn, hạ tầng không bảo đảm, hoặc do bên thứ ba can thiệp.</p>
    <p>Hậu mãi sau bảo hành: Bên A hỗ trợ kỹ thuật, cung cấp phụ tùng thay thế giá ưu đãi; cam kết cung cấp linh kiện chính hãng tối thiểu 05 năm kể từ ngày bàn giao.</p>

    <p class="dieu">Điều 9: Sự kiện Bất khả kháng</p>
    <p>"Sự kiện Bất khả kháng" là sự kiện nằm ngoài tầm kiểm soát, ngăn cản một Bên tuân thủ nghĩa vụ theo Hợp đồng, bao gồm nhưng không giới hạn: thiên tai (hỏa hoạn, động đất, lũ lụt...); chiến tranh, bạo động, đình công; ô nhiễm phóng xạ; hành động khủng bố; chính sách nhà nước, ngân hàng ảnh hưởng đến việc thanh toán cho Bên A.</p>

    <p class="dieu">Điều 10: Điều khoản chung</p>
    <p>Hai bên cam kết thực hiện các điều khoản của Hợp đồng; nếu phát sinh vướng mắc, hai bên trực tiếp bàn bạc giải quyết, thay đổi phải lập thành văn bản bổ sung hoặc phụ lục kèm theo. Tranh chấp không tự giải quyết được thì khởi kiện tại tòa án nơi bị đơn đặt trụ sở. Hợp đồng có hiệu lực kể từ ngày ký và được mặc nhiên thanh lý sau khi hai bên hoàn thành nghĩa vụ. Hợp đồng lập thành 04 bản, mỗi bên giữ 02 bản có giá trị như nhau.</p>

    ${renderChuKy(s)}
    ${renderPhuLuc(s)}
  `;
}

// Khối chữ ký cuối hợp đồng
function renderChuKy(s) {
  return `
    <table class="sig">
      <tr>
        <td><b>ĐẠI DIỆN BÊN A</b><br>${esc(benA.chucVu)}<br><br><br><br><b>${esc(benA.daiDien)}</b></td>
        <td><b>ĐẠI DIỆN BÊN B</b><br>${esc(s.benB.chucVu)}<br><br><br><br><b>${esc(s.benB.daiDien)}</b></td>
      </tr>
    </table>
  `;
}

// Render toàn bộ preview theo loại HĐ
function renderPreview() {
  const c = tinhToan(state);
  const html = state.loai === 'chiTiet' ? renderChiTiet(state, c) : renderDaiTra(state, c);
  document.getElementById('preview').innerHTML = html;
  ganPhuLucEvents();
  // Vẽ ranh giới trang (đọc getBoundingClientRect buộc layout đồng bộ -> số đo chuẩn)
  veTachTrang();
  capNhatZoomMobile();
}

/* ---- Ranh giới trang A4 trực quan (mô phỏng phân trang theo khối) ---- */
let PXPERMM = null;
function mmToPx(mm) {
  if (PXPERMM == null) {
    const d = document.createElement('div');
    d.style.cssText = 'width:100mm;position:absolute;left:-9999px;top:0;visibility:hidden';
    document.body.appendChild(d);
    PXPERMM = d.getBoundingClientRect().width / 100;
    d.remove();
  }
  return mm * PXPERMM;
}

// Mobile: thu trang A4 vừa bề ngang cột preview (đặt biến CSS --m-zoom)
function capNhatZoomMobile() {
  const col = document.querySelector('.preview-col');
  if (!col || !col.clientWidth) return;              // cột đang ẩn -> bỏ qua
  const avail = col.clientWidth - 16;                // trừ padding
  const pageW = mmToPx(210);
  const z = (window.innerWidth <= 820 && avail < pageW) ? Math.max(0.25, avail / pageW) : 1;
  document.documentElement.style.setProperty('--m-zoom', z.toFixed(3));
}

/* Phân trang thật: cắt nội dung bản liền (#preview) thành các tờ A4 rời (#previewPaged),
   giống Print layout của Word/Google Docs. Bản liền vẫn giữ nguyên để in/xuất file. */
function veTachTrang() {
  const wrap = $('pageWrap');
  const paged = $('previewPaged');
  const preview = $('preview');
  const badge = $('soTrangBadge');
  if (!wrap || !paged || !preview) return;

  if (!state.xemTachTrang) {                 // tắt: quay về bản liền
    wrap.classList.remove('paged');
    paged.innerHTML = '';
    if (badge) badge.textContent = '';
    return;
  }

  wrap.classList.add('paged');               // #preview ra ngoài màn hình (vẫn đo được), hiện các tờ
  paged.innerHTML = '';

  const pageH = mmToPx(257);                  // vùng nội dung mỗi tờ A4 (297 - 20 - 20)
  let page = null, used = 0;
  const novaPage = () => { const p = document.createElement('div'); p.className = 'tp-page'; paged.appendChild(p); return p; };
  const newPage = () => { page = novaPage(); used = 0; };
  const elH = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
  };

  // Cắt 1 bảng dài theo từng hàng, lặp lại <thead> ở mỗi tờ
  function splitTable(src) {
    const theadHTML = src.querySelector('thead') ? src.querySelector('thead').outerHTML : '';
    const theadRow = src.querySelector('thead tr');
    const theadH = theadRow ? elH(theadRow) : 0;
    const srcRows = Array.from(src.querySelectorAll('tbody > tr'));
    const rowH = srcRows.map(elH);
    let idx = 0;
    while (idx < srcRows.length) {
      if (used + theadH > pageH && used > 0) newPage();
      const t = document.createElement('table');
      t.className = src.className;
      t.innerHTML = theadHTML + '<tbody></tbody>';
      const tb = t.querySelector('tbody');
      page.appendChild(t);
      used += theadH;
      let placed = 0;
      while (idx < srcRows.length && (used + rowH[idx] <= pageH || placed === 0)) {
        tb.appendChild(srcRows[idx].cloneNode(true));
        used += rowH[idx];
        idx++; placed++;
      }
      if (idx < srcRows.length) newPage();
    }
  }

  newPage();
  const children = Array.from(preview.children);
  for (const child of children) {
    if (child.classList && child.classList.contains('trang-moi') && used > 0) newPage(); // ép sang tờ mới (Phụ lục)
    const h = elH(child);
    const isTable = child.tagName === 'TABLE';
    if (used > 0 && h > pageH - used) {        // không đủ chỗ trên tờ hiện tại
      if (isTable && h > pageH) { newPage(); splitTable(child); continue; }
      newPage();
    }
    if (isTable && h > pageH) { splitTable(child); continue; }
    page.appendChild(child.cloneNode(true));
    used += h;
  }

  const tps = paged.querySelectorAll('.tp-page');
  if (badge) badge.textContent = tps.length + ' trang';

  if (state.danhSoTrang) {                    // số trang ở chân mỗi tờ
    tps.forEach((p, i) => {
      const n = document.createElement('div');
      n.className = 'tp-num';
      n.textContent = 'Trang ' + (i + 1) + ' / ' + tps.length;
      p.appendChild(n);
    });
  }

  ganPhuLucPaged();
}

// Cho phép sửa Phụ lục ngay trên tờ đang xem; phân trang lại khi rời ô (blur) để không nhảy con trỏ
function ganPhuLucPaged() {
  $('previewPaged').querySelectorAll('.phuluc-edit').forEach(el => {
    el.addEventListener('input', () => {
      if (el.dataset.pl === 'I') state.phuLucI = el.innerHTML; else state.phuLucII = el.innerHTML;
    });
    el.addEventListener('blur', () => renderPreview());
  });
}

// Bật/tắt luật @page đánh số trang cho bản in PDF (nếu trình duyệt hỗ trợ margin-box)
function capNhatStyleSoTrang() {
  let st = document.getElementById('stSoTrang');
  if (state.danhSoTrang) {
    if (!st) { st = document.createElement('style'); st.id = 'stSoTrang'; document.head.appendChild(st); }
    st.textContent = '@media print{@page{margin:20mm;@bottom-center{content:"Trang " counter(page) " / " counter(pages);font-family:\'Times New Roman\',serif;font-size:11pt;color:#000;}}}';
  } else if (st) {
    st.remove();
  }
}

/* ============================ 5. FORM <-> STATE ============================ */

const $ = (id) => document.getElementById(id);

// Vẽ lại bảng hàng hóa trong form từ state
function veHangHoa() {
  const body = $('hhBody');
  const c = tinhToan(state);
  body.innerHTML = state.hangHoa.map((h, i) => `
    <tr data-i="${i}">
      <td>${i + 1}</td>
      <td class="col-ten"><textarea rows="2" data-f="ten">${esc(h.ten)}</textarea></td>
      <td><input type="text" data-f="dvt" value="${esc(h.dvt)}"></td>
      <td><input type="text" data-f="soLuong" value="${esc(h.soLuong)}"></td>
      <td><input type="text" data-f="donGia" value="${esc(fmt(h.donGia))}"></td>
      <td class="thanh-tien">${fmt(c.rows[i].thanhTien)}</td>
      <td><button class="btn small danger xoa-hh" title="Xóa">✕</button></td>
    </tr>
  `).join('');
}

// Vẽ lại bảng đợt trong form từ state
function veDot() {
  const body = $('dotBody');
  const c = tinhToan(state);
  body.innerHTML = state.cacDot.map((d, i) => `
    <tr data-i="${i}">
      <td>${i + 1}</td>
      <td><input type="text" data-f="phanTram" value="${esc(d.phanTram)}"></td>
      <td class="thanh-tien">${fmt(c.tienDot[i])}</td>
      <td><textarea rows="2" data-f="moTa">${esc(d.moTa)}</textarea></td>
      <td><button class="btn small danger xoa-dot" title="Xóa">✕</button></td>
    </tr>
  `).join('');
}

// Cập nhật hộp tổng tiền trong form
function veTongBox() {
  const c = tinhToan(state);
  $('tongBox').innerHTML = `
    <div class="line"><span>Tổng trước thuế</span><b>${fmt(c.tongTruocThue)}</b></div>
    <div class="line"><span>Thuế GTGT (${esc(state.thueSuat)}%)</span><b>${fmt(c.tienThue)}</b></div>
    <div class="line grand"><span>TỔNG THANH TOÁN</span><span>${fmt(c.tongThanhToan)} đ</span></div>
    <div class="bangchu">Bằng chữ: ${esc(c.bangChu)}</div>
  `;
}

// Đọc toàn bộ input chung (không gồm bảng động) vào state
function docFormChungVaoState() {
  state.soHopDong = $('soHopDong').value;
  state.ngay = $('ngay').value;
  state.thang = $('thang').value;
  state.nam = $('nam').value;
  state.diaDiemKy = $('diaDiemKy').value;
  state.thueSuat = parseNum($('thueSuat').value);
  state.benB = {
    tenCty: $('b_tenCty').value, diaChi: $('b_diaChi').value,
    daiDien: $('b_daiDien').value, chucVu: $('b_chucVu').value,
    mst: $('b_mst').value, dienThoai: $('b_dienThoai').value,
    taiKhoan: $('b_taiKhoan').value, nganHang: $('b_nganHang').value
  };
  state.kemPhuLuc = $('kemPhuLuc').checked;
  state.xemTachTrang = $('xemTachTrang').checked;
  state.danhSoTrang = $('danhSoTrang').checked;
}

// Đổ state vào các input chung (khi load nháp hoặc đổi loại HĐ)
function veLaiFormChung() {
  document.querySelector(`input[name="loai"][value="${state.loai}"]`).checked = true;
  $('soHopDong').value = state.soHopDong;
  $('ngay').value = state.ngay;
  $('thang').value = state.thang;
  $('nam').value = state.nam;
  $('diaDiemKy').value = state.diaDiemKy;
  $('thueSuat').value = state.thueSuat;
  $('b_tenCty').value = state.benB.tenCty;
  $('b_diaChi').value = state.benB.diaChi;
  $('b_daiDien').value = state.benB.daiDien;
  $('b_chucVu').value = state.benB.chucVu;
  $('b_mst').value = state.benB.mst;
  $('b_dienThoai').value = state.benB.dienThoai;
  $('b_taiKhoan').value = state.benB.taiKhoan || '';
  $('b_nganHang').value = state.benB.nganHang || '';
  $('kemPhuLuc').checked = state.kemPhuLuc;
  $('xemTachTrang').checked = state.xemTachTrang !== false;
  $('danhSoTrang').checked = !!state.danhSoTrang;
  $('fsPhuLuc').style.display = state.loai === 'chiTiet' ? '' : 'none';
  capNhatStyleSoTrang();
}

// Vẽ lại toàn bộ form + preview (dùng khi load/đổi loại)
function veLaiTatCa() {
  veLaiFormChung();
  veHangHoa();
  veDot();
  veTongBox();
  renderPreview();
}

// Cập nhật nhẹ khi gõ input (không rebuild bảng để không mất focus)
function capNhat() {
  docFormChungVaoState();
  // cập nhật ô "thành tiền" từng dòng hàng hóa
  const c = tinhToan(state);
  document.querySelectorAll('#hhBody tr').forEach((tr, i) => {
    const cell = tr.querySelector('.thanh-tien');
    if (cell) cell.textContent = fmt(c.rows[i] ? c.rows[i].thanhTien : 0);
  });
  document.querySelectorAll('#dotBody tr').forEach((tr, i) => {
    const cell = tr.querySelector('.thanh-tien');
    if (cell) cell.textContent = fmt(c.tienDot[i] || 0);
  });
  veTongBox();
  renderPreview();
}

/* ---- Gắn sự kiện input cho bảng hàng hóa & đợt (đọc vào state khi gõ) ---- */
function ganSuKienBang() {
  $('hhBody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const i = +tr.dataset.i;
    const f = e.target.dataset.f;
    if (!state.hangHoa[i] || !f) return;
    if (f === 'donGia' || f === 'soLuong') state.hangHoa[i][f] = parseNum(e.target.value);
    else state.hangHoa[i][f] = e.target.value;
    capNhat();
  });
  $('dotBody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const i = +tr.dataset.i;
    const f = e.target.dataset.f;
    if (!state.cacDot[i] || !f) return;
    if (f === 'phanTram') state.cacDot[i][f] = parseNum(e.target.value);
    else state.cacDot[i][f] = e.target.value;
    capNhat();
  });
  // Xóa dòng
  $('hhBody').addEventListener('click', (e) => {
    if (!e.target.classList.contains('xoa-hh')) return;
    const i = +e.target.closest('tr').dataset.i;
    state.hangHoa.splice(i, 1);
    veHangHoa(); veTongBox(); renderPreview();
  });
  $('dotBody').addEventListener('click', (e) => {
    if (!e.target.classList.contains('xoa-dot')) return;
    const i = +e.target.closest('tr').dataset.i;
    state.cacDot.splice(i, 1);
    veDot(); veTongBox(); renderPreview();
  });
}

// Phụ lục contenteditable -> lưu vào state khi người dùng gõ
function ganPhuLucEvents() {
  document.querySelectorAll('#preview .phuluc-edit').forEach(el => {
    el.addEventListener('input', () => {
      if (el.dataset.pl === 'I') state.phuLucI = el.innerHTML;
      else state.phuLucII = el.innerHTML;
      veTachTrang();   // chiều cao đổi -> cập nhật ranh giới trang
    });
  });
}

/* ============================ 6. LƯU NHÁP / DANH SÁCH ============================ */

function layDanhSach() {
  try { return JSON.parse(localStorage.getItem(LS_DS) || '[]'); }
  catch (e) { return []; }
}
function luuDanhSach(ds) { localStorage.setItem(LS_DS, JSON.stringify(ds)); }

function luuNhap() {
  docFormChungVaoState();
  const ds = layDanhSach();
  if (!state.id) state.id = Date.now();
  const ban = JSON.parse(JSON.stringify(state));
  ban.ngayTao = new Date().toLocaleString('vi-VN');
  const idx = ds.findIndex(x => x.id === ban.id);
  if (idx >= 0) ds[idx] = ban; else ds.push(ban);
  luuDanhSach(ds);
  thongBao('Đã lưu nháp: ' + (ban.soHopDong || '(chưa có số)'));
}

function moDanhSach() {
  const ds = layDanhSach();
  const body = $('danhSachBody');
  if (!ds.length) {
    body.innerHTML = '<p class="hint">Chưa có hợp đồng nào được lưu.</p>';
  } else {
    body.innerHTML = ds.slice().reverse().map(hd => `
      <div class="saved-item" data-id="${hd.id}">
        <div class="meta">
          <b>${esc(hd.soHopDong || '(chưa có số)')}</b>
          <small> · ${hd.loai === 'chiTiet' ? 'Chi tiết' : 'Đại trà'} · ${esc(hd.benB && hd.benB.tenCty || '')}</small><br>
          <small>${esc(hd.ngayTao || '')}</small>
        </div>
        <div class="btn-row" style="margin:0">
          <button class="btn small primary load-hd">Mở</button>
          <button class="btn small danger xoa-hd">Xóa</button>
        </div>
      </div>
    `).join('');
  }
  $('modalDanhSach').classList.add('show');
}

function ganSuKienDanhSach() {
  $('danhSachBody').addEventListener('click', (e) => {
    const item = e.target.closest('.saved-item'); if (!item) return;
    const id = +item.dataset.id;
    const ds = layDanhSach();
    const hd = ds.find(x => x.id === id);
    if (e.target.classList.contains('load-hd') && hd) {
      state = JSON.parse(JSON.stringify(hd));
      // đảm bảo đủ field
      state.hangHoa = state.hangHoa || [];
      state.cacDot = state.cacDot || [];
      veLaiTatCa();
      $('modalDanhSach').classList.remove('show');
      chuyenTab('tab-hopdong');
      thongBao('Đã mở hợp đồng ' + (hd.soHopDong || ''));
    }
    if (e.target.classList.contains('xoa-hd')) {
      if (confirm('Xóa hợp đồng này?')) {
        luuDanhSach(ds.filter(x => x.id !== id));
        moDanhSach();
      }
    }
  });
  $('btnDongModal').addEventListener('click', () => $('modalDanhSach').classList.remove('show'));
  $('modalDanhSach').addEventListener('click', (e) => {
    if (e.target.id === 'modalDanhSach') e.target.classList.remove('show');
  });
}

/* ============================ 7. XUẤT PDF / DOCX ============================ */

function xuatPDF() {
  if (state.danhSoTrang) {
    thongBao('Mẹo: trong hộp thoại in, bật "Headers and footers" để có số trang trên PDF.');
  }
  window.print();
}

// Khổ giấy A4 tính bằng twips (1mm ≈ 56.6929 twips): 210mm×297mm, lề 20mm.
const A4 = { W: 11906, H: 16838, MARGIN: 1134 };

// Footer DOCX: "Trang X / Y" bằng trường PAGE / NUMPAGES (Word tự cập nhật).
const FOOTER_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
  '<w:p><w:pPr><w:jc w:val="center"/><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/></w:rPr></w:pPr>' +
  '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">Trang </w:t></w:r>' +
  '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
  '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' +
  '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
  '<w:r><w:t>1</w:t></w:r>' +
  '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
  '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve"> / </w:t></w:r>' +
  '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
  '<w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>' +
  '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
  '<w:r><w:t>1</w:t></w:r>' +
  '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
  '</w:p></w:ftr>';

async function xuatDocx() {
  if (!window.htmlDocx) {
    alert('Chưa tải được thư viện xuất DOCX (cần kết nối Internet). Bạn vẫn có thể dùng "Xuất PDF".');
    return;
  }
  const noiDung = document.getElementById('preview').innerHTML;
  // CSS nhúng vào file Word: font, bảng có viền, và luật ngắt trang để Word phân trang đúng.
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>
      body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.5;}
      p{margin:4px 0;text-align:justify;}
      h1{font-size:15pt;text-align:center;} h2{font-size:14pt;text-align:center;} h3{text-align:center;}
      table.hh{border-collapse:collapse;width:100%;}
      table.hh td,table.hh th{border:1px solid #000;padding:4px;font-size:12pt;vertical-align:top;}
      table.hh th{text-align:center;font-weight:bold;}
      table.hh tr{page-break-inside:avoid;}
      table.hh thead{display:table-header-group;}
      .sig{width:100%;border-collapse:collapse;page-break-inside:avoid;}
      .sig td{border:none;text-align:center;width:50%;}
      .center{text-align:center;} .right{text-align:right;}
      .num{text-align:right;} .ctr{text-align:center;} .dieu{font-weight:bold;}
      .phuluc-edit{border:none;padding:0;}
      .trang-moi{page-break-before:always;}
    </style></head><body>${noiDung}</body></html>`;

  // html-docx-js mặc định khổ Letter (12240×15840). Tạo blob rồi vá lại sang A4.
  const letterBlob = window.htmlDocx.asBlob(html, {
    orientation: 'portrait',
    margins: { top: A4.MARGIN, right: A4.MARGIN, bottom: A4.MARGIN, left: A4.MARGIN }
  });

  let outBlob = letterBlob;
  if (window.JSZip) {
    try {
      const zip = await window.JSZip.loadAsync(letterBlob);
      let doc = await zip.file('word/document.xml').async('string');
      // Ép khổ giấy A4 (thay đúng thông số Letter trong <w:pgSz>)
      doc = doc.replace('w:w="12240"', 'w:w="' + A4.W + '"')
               .replace('w:h="15840"', 'w:h="' + A4.H + '"');

      // Đánh số trang: thêm footer1.xml + khai báo + tham chiếu trong sectPr
      if (state.danhSoTrang) {
        zip.file('word/footer1.xml', FOOTER_XML);

        let ct = await zip.file('[Content_Types].xml').async('string');
        if (ct.indexOf('footer1.xml') < 0) {
          ct = ct.replace('</Types>',
            '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>');
          zip.file('[Content_Types].xml', ct);
        }
        let rels = await zip.file('word/_rels/document.xml.rels').async('string');
        if (rels.indexOf('ksFooter') < 0) {
          rels = rels.replace('</Relationships>',
            '<Relationship Id="ksFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>');
          zip.file('word/_rels/document.xml.rels', rels);
        }
        // Tham chiếu footer ngay sau <w:sectPr>
        doc = doc.replace('<w:sectPr>', '<w:sectPr><w:footerReference w:type="default" r:id="ksFooter"/>');
      }

      zip.file('word/document.xml', doc);
      outBlob = await zip.generateAsync({
        type: 'blob',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    } catch (e) {
      console.warn('Không vá được khổ A4/footer, dùng bản mặc định:', e);
      outBlob = letterBlob;
    }
  }

  const url = URL.createObjectURL(outBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `HopDong_${(state.soHopDong || 'demo').replace(/[\\/:*?"<>|]/g, '-')}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ============================ 8. TAB & BÊN A ============================ */

function chuyenTab(id) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === id));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  capNhatZoomMobile();   // cột preview vừa hiện lại -> tính lại zoom mobile
}

// Đổ Bên A vào form tab 3
function veLaiFormBenA() {
  $('a_tenCty').value = benA.tenCty;
  $('a_diaChi').value = benA.diaChi;
  $('a_daiDien').value = benA.daiDien;
  $('a_chucVu').value = benA.chucVu;
  $('a_mst').value = benA.mst;
  $('a_dienThoai').value = benA.dienThoai;
  $('a_taiKhoan').value = benA.taiKhoan;
  $('a_nganHang').value = benA.nganHang;
}

function luuBenA() {
  benA = {
    tenCty: $('a_tenCty').value, diaChi: $('a_diaChi').value,
    daiDien: $('a_daiDien').value, chucVu: $('a_chucVu').value,
    mst: $('a_mst').value, dienThoai: $('a_dienThoai').value,
    taiKhoan: $('a_taiKhoan').value, nganHang: $('a_nganHang').value
  };
  localStorage.setItem(LS_BENA, JSON.stringify(benA));
  renderPreview();
  thongBao('Đã lưu thông tin Bên A.');
}

// Thông báo nhỏ (toast tối giản)
let toastTimer = null;
function thongBao(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#1a7f37;color:#fff;padding:10px 18px;border-radius:8px;z-index:100;box-shadow:0 4px 16px rgba(0,0,0,.3);font-weight:600';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.display = 'none'; }, 2500);
}

/* ============================ 9. KHỞI TẠO ============================ */

function doiLoaiHopDong(loai) {
  // Giữ lại Bên B & thông tin chung, chỉ đổi cấu trúc đợt + cột bảng theo loại.
  const giu = {
    soHopDong: state.soHopDong, ngay: state.ngay, thang: state.thang, nam: state.nam,
    diaDiemKy: state.diaDiemKy, benB: state.benB, hangHoa: state.hangHoa,
    thueSuat: state.thueSuat, phuLucI: state.phuLucI, phuLucII: state.phuLucII
  };
  const daDoiHang = JSON.stringify(state.hangHoa) === JSON.stringify(hangHoaMacDinh(state.loai));
  const moi = trangThaiMoi(loai);
  // Nếu người dùng đã sửa hàng hóa/bên B thì giữ; nếu vẫn là mẫu mặc định thì thay theo loại mới
  const xemTach = state.xemTachTrang, danhSo = state.danhSoTrang;
  state = moi;
  if (!daDoiHang) state.hangHoa = giu.hangHoa;
  state.thueSuat = giu.thueSuat;
  state.phuLucI = giu.phuLucI;
  state.phuLucII = giu.phuLucII;
  state.xemTachTrang = xemTach;
  state.danhSoTrang = danhSo;
  veLaiTatCa();
}

/* ============================================================================
   TAB 2 — TÍNH GIÁ NHẬP HÀNG TQ & GIÁ BÁN
   Luồng: giá NCC + VC-TQ (RMB) ×SL ×tỷ giá = quy đổi (VNĐ); + VC-VN (auto từ m³
   hoặc đè tay); + %bảo hành = vốn; giá bán theo gross hoặc nhập tay; lợi nhuận.
   Công thức đã kiểm chứng với bảng thực tế của khách (mục 10.2 CONTEXT).
   ========================================================================== */

const LS_CAUHINH = 'cauHinhVanChuyen';
const LS_BANGGIA = 'bangGiaVanChuyen';

const cauHinh_default = {
  donGiaVCVN: 1000000,   // đ/m³ (ship TQ→VN, tính theo thể tích)
  donGiaVCVNkg: 15000,   // đ/kg (ship TQ→VN, tính theo cân nặng) — sửa theo giá thực tế
  tyGia: 4100,           // RMB→VND
  grossMacDinh: 25,      // %
  baoHanhMacDinh: 0      // % dự phòng bảo hành
};

function layCauHinh() {
  try {
    const s = localStorage.getItem(LS_CAUHINH);
    return s ? Object.assign({}, cauHinh_default, JSON.parse(s)) : Object.assign({}, cauHinh_default);
  } catch (e) { return Object.assign({}, cauHinh_default); }
}

// Tách chuỗi kích thước "5500x2000x2800" / "5500*2000*2800" / "5500 2000 2800"
function tachKichThuoc(str) {
  const p = String(str || '').split(/[^\d.,]+/).filter(Boolean).map(parseNum);
  return { dai: p[0] || 0, rong: p[1] || 0, cao: p[2] || 0 };
}

// Tính 1 dòng: nhận row + cấu hình, trả các giá trị đã tính
function tinhDong(r, cfg) {
  const dai = parseNum(r.dai), rong = parseNum(r.rong), cao = parseNum(r.cao);
  const sl = parseNum(r.sl);
  const tyGia = parseNum(r.tyGia) || cfg.tyGia;
  const giaNCC = parseNum(r.giaNCC), vcTQ = parseNum(r.vcTQ);
  const pctBH = parseNum(r.pctBH);

  const theTich = dai * rong * cao / 1e9;                 // mm³ → m³
  const kg = parseNum(r.kg);
  const vcMode = r.vcMode === 'kg' ? 'kg' : 'm3';         // tính VC-VN theo cân nặng hay thể tích
  let vcVN;
  if (r.vcVNManual) vcVN = parseNum(r.vcVN);              // đè tay
  else if (vcMode === 'kg') vcVN = Math.round(kg * sl * (cfg.donGiaVCVNkg || 0));
  else vcVN = Math.round(theTich * sl * cfg.donGiaVCVN);
  const ttNCC = (giaNCC + vcTQ) * sl;                     // RMB
  const quyDoi = ttNCC * tyGia;                           // VNĐ
  const vonTruocBH = quyDoi + vcVN;
  const cpBH = Math.round(pctBH / 100 * vonTruocBH);
  const ttVon = vonTruocBH + cpBH;
  const donGiaVon = sl ? Math.round(ttVon / sl) : 0;

  let gross, ttBan, donGiaBan;
  if (r.banMode === 'gia') {                              // nhập giá bán tay
    donGiaBan = parseNum(r.donGiaBan);
    ttBan = donGiaBan * sl;
    gross = ttBan ? (1 - ttVon / ttBan) * 100 : 0;
  } else {                                                // theo gross margin
    gross = parseNum(r.gross);
    ttBan = gross < 100 ? Math.round(ttVon / (1 - gross / 100)) : 0;
    donGiaBan = sl ? Math.round(ttBan / sl) : 0;
  }
  const loiNhuan = ttBan - ttVon;
  const tySuat = ttBan ? loiNhuan / ttBan * 100 : 0;

  return { theTich, vcMode, tyGia, vcVN, ttNCC, quyDoi, ttVon, donGiaVon, gross, ttBan, donGiaBan, loiNhuan, tySuat };
}

// Chế độ B — hàm tính nhanh tách riêng (sau dễ thay nguồn nhập bằng LLM)
function tinhNhanh(input, cfg) {
  cfg = cfg || layCauHinh();
  const kt = tachKichThuoc(input.kichThuoc);
  const row = {
    dai: kt.dai, rong: kt.rong, cao: kt.cao,
    kg: parseNum(input.kg),
    vcMode: input.vcMode === 'kg' ? 'kg' : 'm3',
    sl: parseNum(input.sl) || 1,
    giaNCC: parseNum(input.giaNCC), vcTQ: parseNum(input.vcTQ),
    tyGia: cfg.tyGia, pctBH: cfg.baoHanhMacDinh,
    banMode: 'gross', gross: cfg.grossMacDinh, vcVNManual: false
  };
  const c = tinhDong(row, cfg);
  c.kt = kt;
  return c;
}

// Định dạng phần trăm: 31.21 -> "31,21%"
function fmtPct(n) { return (Number(n) || 0).toFixed(2).replace('.', ',') + '%'; }
// Định dạng m³ gọn: 30.8 -> "30,8"
function fmtM3(n) { return (Number(n) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 3 }); }

/* ---- State bảng (chế độ A) ---- */
let state2 = { rows: layBangGia() };

function layBangGia() {
  try {
    const s = localStorage.getItem(LS_BANGGIA);
    if (s) return JSON.parse(s);
  } catch (e) {}
  // Dữ liệu mẫu (khớp bảng thực tế của khách để thấy ngay công thức đúng)
  return [
    { khach: 'Máy cắt gáy sách', model: '', dai: '', rong: '', cao: '', kg: '', sl: 1,
      giaNCC: 8500, tyGia: 4100, vcTQ: 500, vcVN: 3000000, vcVNManual: true,
      pctBH: 0, banMode: 'gia', gross: 25, donGiaBan: 58000000 },
    { khach: 'Máy cắt gáy sách', model: '', dai: '', rong: '', cao: '', kg: '', sl: 1,
      giaNCC: 8500, tyGia: 4100, vcTQ: 500, vcVN: 3000000, vcVNManual: true,
      pctBH: 0, banMode: 'gia', gross: 25, donGiaBan: 55000000 }
  ];
}

function dongVCMoi() {
  const cfg = layCauHinh();
  return { khach: '', model: '', dai: '', rong: '', cao: '', kg: '', sl: 1,
    giaNCC: 0, tyGia: cfg.tyGia, vcTQ: 0, vcVN: '', vcVNManual: false, vcMode: 'm3',
    pctBH: cfg.baoHanhMacDinh, banMode: 'gross', gross: cfg.grossMacDinh, donGiaBan: 0 };
}

// Vẽ toàn bộ bảng (dùng khi thêm/xóa/tải)
function veBangGia() {
  const cfg = layCauHinh();
  const body = $('vcBody');
  body.innerHTML = state2.rows.map((r, i) => {
    const c = tinhDong(r, cfg);
    const grossVal = r.banMode === 'gross' ? esc(r.gross) : fmtPct(c.gross).replace('%', '');
    const banVal = r.banMode === 'gia' ? fmt(parseNum(r.donGiaBan)) : fmt(c.donGiaBan);
    const vcVNval = r.vcVNManual ? fmt(parseNum(r.vcVN)) : fmt(c.vcVN);
    return `<tr data-i="${i}">
      <td>${i + 1}</td>
      <td class="txt"><input data-f="khach" value="${esc(r.khach)}"></td>
      <td class="txt" style="min-width:80px"><input data-f="model" value="${esc(r.model)}" style="min-width:70px"></td>
      <td><input data-f="dai" value="${esc(r.dai)}"></td>
      <td><input data-f="rong" value="${esc(r.rong)}"></td>
      <td><input data-f="cao" value="${esc(r.cao)}"></td>
      <td class="calc" data-c="theTich">${fmtM3(c.theTich)}</td>
      <td><input data-f="kg" value="${esc(r.kg)}"></td>
      <td><input data-f="sl" value="${esc(r.sl)}"></td>
      <td><input data-f="giaNCC" value="${fmt(parseNum(r.giaNCC))}"></td>
      <td class="calc" data-c="ttNCC">${fmt(c.ttNCC)}</td>
      <td><input data-f="tyGia" value="${esc(r.tyGia)}"></td>
      <td><input data-f="vcTQ" value="${esc(r.vcTQ)}"></td>
      <td class="vc-vn-cell">
        <select data-f="vcMode" class="vc-mode">
          <option value="m3"${r.vcMode !== 'kg' ? ' selected' : ''}>m³</option>
          <option value="kg"${r.vcMode === 'kg' ? ' selected' : ''}>kg</option>
        </select>
        <input data-f="vcVN" value="${vcVNval}">
      </td>
      <td><input data-f="pctBH" value="${esc(r.pctBH)}"></td>
      <td class="calc" data-c="donGiaVon">${fmt(c.donGiaVon)}</td>
      <td class="calc" data-c="ttVon">${fmt(c.ttVon)}</td>
      <td><input data-f="gross" value="${grossVal}"></td>
      <td><input data-f="donGiaBan" value="${banVal}"></td>
      <td class="calc" data-c="ttBan">${fmt(c.ttBan)}</td>
      <td class="calc" data-c="tySuat">${fmtPct(c.tySuat)}</td>
      <td class="calc ln" data-c="loiNhuan">${fmt(c.loiNhuan)}</td>
      <td><span class="xoa-vc" title="Xóa dòng">✕</span></td>
    </tr>`;
  }).join('');
  capNhatTongVC();
}

// Cập nhật ô tính của 1 dòng khi gõ (không rebuild cả bảng để giữ focus)
function capNhatDongVC(i) {
  const cfg = layCauHinh();
  const r = state2.rows[i];
  const c = tinhDong(r, cfg);
  const tr = $('vcBody').querySelector('tr[data-i="' + i + '"]');
  if (!tr) return;
  const setC = (name, val) => { const el = tr.querySelector('[data-c="' + name + '"]'); if (el) el.textContent = val; };
  setC('theTich', fmtM3(c.theTich));
  setC('ttNCC', fmt(c.ttNCC));
  setC('donGiaVon', fmt(c.donGiaVon));
  setC('ttVon', fmt(c.ttVon));
  setC('ttBan', fmt(c.ttBan));
  setC('tySuat', fmtPct(c.tySuat));
  setC('loiNhuan', fmt(c.loiNhuan));
  // Cập nhật ô bán/gross còn lại (ô không được gõ)
  const gInp = tr.querySelector('[data-f="gross"]');
  const bInp = tr.querySelector('[data-f="donGiaBan"]');
  if (r.banMode === 'gia') { if (gInp && document.activeElement !== gInp) gInp.value = c.gross.toFixed(2).replace('.', ','); }
  else { if (bInp && document.activeElement !== bInp) bInp.value = fmt(c.donGiaBan); }
  // VC-VN auto hiển thị nếu không đè tay
  if (!r.vcVNManual) { const v = tr.querySelector('[data-f="vcVN"]'); if (v && document.activeElement !== v) v.value = fmt(c.vcVN); }
}

// Dòng tổng cộng
function capNhatTongVC() {
  const cfg = layCauHinh();
  let sl = 0, ttNCC = 0, vcVN = 0, ttVon = 0, ttBan = 0, ln = 0;
  state2.rows.forEach(r => {
    const c = tinhDong(r, cfg);
    sl += parseNum(r.sl); ttNCC += c.ttNCC; vcVN += c.vcVN; ttVon += c.ttVon; ttBan += c.ttBan; ln += c.loiNhuan;
  });
  const tySuat = ttBan ? ln / ttBan * 100 : 0;
  $('vcFoot').innerHTML = `<tr>
    <td colspan="8" style="text-align:right">TỔNG CỘNG</td>
    <td>${fmt(sl)}</td><td></td><td>${fmt(ttNCC)}</td><td></td><td></td>
    <td>${fmt(vcVN)}</td><td></td><td></td><td>${fmt(ttVon)}</td>
    <td></td><td></td><td>${fmt(ttBan)}</td><td>${fmtPct(tySuat)}</td>
    <td class="ln" style="color:var(--xanh-la)">${fmt(ln)}</td><td></td>
  </tr>`;
}

// Vẽ kết quả Tính nhanh
function veTinhNhanh() {
  const c = tinhNhanh({
    kichThuoc: $('qKichThuoc').value, giaNCC: $('qGiaNCC').value,
    vcTQ: $('qVcTQ').value, sl: $('qSL').value,
    kg: $('qKg').value, vcMode: $('qVcMode').value
  });
  const card = (lbl, val, hi) => `<div class="qr-card${hi ? ' hi' : ''}"><div class="lbl">${lbl}</div><div class="val">${val}</div></div>`;
  $('quickResult').innerHTML = `
    <div class="qr-grid">
      ${card('Thể tích', fmtM3(c.theTich) + ' m³')}
      ${card('VC-VN (' + (c.vcMode === 'kg' ? 'theo kg' : 'theo m³') + ')', fmt(c.vcVN) + ' đ')}
      ${card('Thành tiền vốn', fmt(c.ttVon) + ' đ')}
      ${card('Đơn giá vốn', fmt(c.donGiaVon) + ' đ')}
      ${card('Giá bán (gross ' + fmtPct(c.gross) + ')', fmt(c.ttBan) + ' đ', true)}
      ${card('Đơn giá bán', fmt(c.donGiaBan) + ' đ', true)}
      ${card('Lợi nhuận', fmt(c.loiNhuan) + ' đ', true)}
      ${card('Tỷ suất LN', fmtPct(c.tySuat), true)}
    </div>
    <div class="qr-bangchu">Giá bán bằng chữ: ${esc(docSoBangChu(c.ttBan))}</div>`;
}

// HTML bảng giá độc lập để xuất PDF/DOCX
function htmlBangGia() {
  const cfg = layCauHinh();
  let rows = '', sl = 0, ttNCC = 0, vcVN = 0, ttVon = 0, ttBan = 0, ln = 0;
  state2.rows.forEach((r, i) => {
    const c = tinhDong(r, cfg);
    sl += parseNum(r.sl); ttNCC += c.ttNCC; vcVN += c.vcVN; ttVon += c.ttVon; ttBan += c.ttBan; ln += c.loiNhuan;
    rows += `<tr>
      <td>${i + 1}</td><td class="txt">${esc(r.khach)}</td><td class="txt">${esc(r.model)}</td>
      <td>${esc(r.dai)}</td><td>${esc(r.rong)}</td><td>${esc(r.cao)}</td>
      <td>${fmtM3(c.theTich)}</td><td>${esc(r.kg)}</td><td>${fmt(parseNum(r.sl))}</td>
      <td>${fmt(parseNum(r.giaNCC))}</td><td>${fmt(c.ttNCC)}</td><td>${fmt(c.tyGia)}</td>
      <td>${fmt(parseNum(r.vcTQ))}</td><td>${fmt(c.vcVN)}</td><td>${esc(r.pctBH)}</td>
      <td>${fmt(c.donGiaVon)}</td><td>${fmt(c.ttVon)}</td><td>${fmtPct(c.gross)}</td>
      <td>${fmt(c.donGiaBan)}</td><td>${fmt(c.ttBan)}</td><td>${fmtPct(c.tySuat)}</td><td>${fmt(c.loiNhuan)}</td>
    </tr>`;
  });
  const tySuat = ttBan ? ln / ttBan * 100 : 0;
  const foot = `<tr class="tong">
    <td colspan="8">TỔNG CỘNG</td><td>${fmt(sl)}</td><td></td><td>${fmt(ttNCC)}</td><td></td><td></td>
    <td>${fmt(vcVN)}</td><td></td><td></td><td>${fmt(ttVon)}</td><td></td><td></td>
    <td>${fmt(ttBan)}</td><td>${fmtPct(tySuat)}</td><td>${fmt(ln)}</td></tr>`;
  return `<h2 style="text-align:center;font-family:'Times New Roman',serif">BẢNG TÍNH GIÁ NHẬP &amp; GIÁ BÁN</h2>
    <table class="bg">
      <thead>
        <tr>
          <th>STT</th><th>Khách hàng / Sản phẩm</th><th>Model</th><th>Dài</th><th>Rộng</th><th>Cao</th>
          <th>Thể tích (m³)</th><th>K.Lượng (kg)</th><th>SL</th><th>Đơn giá NCC (RMB)</th><th>TT NCC (RMB)</th>
          <th>Tỷ giá</th><th>VC-TQ (RMB)</th><th>VC-VN (VNĐ)</th><th>% BH</th><th>Đơn giá vốn</th><th>TT vốn</th>
          <th>Gross</th><th>Đơn giá bán</th><th>TT bán</th><th>Tỷ suất</th><th>Lợi nhuận</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody><tfoot>${foot}</tfoot>
    </table>`;
}

function xuatDocxBangGia() {
  if (!window.htmlDocx) { alert('Chưa tải được thư viện xuất DOCX (cần Internet).'); return; }
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:'Times New Roman',serif;font-size:11pt;}
    table.bg{border-collapse:collapse;width:100%;}
    table.bg td,table.bg th{border:1px solid #000;padding:3px 4px;font-size:8pt;text-align:right;}
    table.bg th{background:#fcd34d;text-align:center;}
    table.bg td.txt{text-align:left;} table.bg tr.tong td{background:#eef1f5;font-weight:bold;}
    </style></head><body>${htmlBangGia()}</body></html>`;

  (async function () {
    const letter = window.htmlDocx.asBlob(html, { orientation: 'landscape', margins: { top: 720, right: 720, bottom: 720, left: 720 } });
    let out = letter;
    if (window.JSZip) {
      try {
        const zip = await window.JSZip.loadAsync(letter);
        // A4 ngang: html-docx-js landscape = 15840×12240 (Letter) -> A4 16838×11906
        let doc = await zip.file('word/document.xml').async('string');
        doc = doc.replace('w:w="15840"', 'w:w="16838"').replace('w:h="12240"', 'w:h="11906"');
        zip.file('word/document.xml', doc);
        out = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      } catch (e) { out = letter; }
    }
    taiFile(out, 'BangGia_' + new Date().toISOString().slice(0, 10) + '.docx');
  })();
}

function xuatPdfBangGia() {
  const w = window.open('', '_blank');
  if (!w) { alert('Trình duyệt chặn cửa sổ in. Cho phép pop-up rồi thử lại.'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Bảng giá</title><style>
    @page{size:A4 landscape;margin:10mm;}
    body{font-family:'Times New Roman',serif;margin:0;}
    table.bg{border-collapse:collapse;width:100%;}
    table.bg td,table.bg th{border:1px solid #000;padding:3px 4px;font-size:8pt;text-align:right;}
    table.bg th{background:#fcd34d;text-align:center;} table.bg td.txt{text-align:left;}
    table.bg tr.tong td{background:#eef1f5;font-weight:bold;}
    </style></head><body>${htmlBangGia()}</body></html>`);
  w.document.close(); w.focus();
  setTimeout(() => w.print(), 350);
}

// Tải blob về máy
function taiFile(blob, ten) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = ten;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function initTab2() {
  const cfg = layCauHinh();
  // Cấu hình
  $('cfgTyGia').value = cfg.tyGia;
  $('cfgVCVN').value = cfg.donGiaVCVN;
  $('cfgVCVNkg').value = cfg.donGiaVCVNkg;
  $('cfgGross').value = cfg.grossMacDinh;
  $('cfgBH').value = cfg.baoHanhMacDinh;
  $('btnLuuCauHinh').addEventListener('click', () => {
    const moi = {
      donGiaVCVN: parseNum($('cfgVCVN').value),
      donGiaVCVNkg: parseNum($('cfgVCVNkg').value),
      tyGia: parseNum($('cfgTyGia').value),
      grossMacDinh: parseNum($('cfgGross').value),
      baoHanhMacDinh: parseNum($('cfgBH').value)
    };
    localStorage.setItem(LS_CAUHINH, JSON.stringify(moi));
    veBangGia(); veTinhNhanh();
    thongBao('Đã lưu cấu hình.');
  });

  // Tính nhanh
  ['qKichThuoc', 'qGiaNCC', 'qVcTQ', 'qSL', 'qKg', 'qVcMode'].forEach(id => {
    $(id).addEventListener('input', veTinhNhanh);
    $(id).addEventListener('change', veTinhNhanh);
  });
  veTinhNhanh();

  // Bảng giá
  veBangGia();
  $('vcBody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const i = +tr.dataset.i, f = e.target.dataset.f, r = state2.rows[i];
    if (!r || !f) return;
    if (f === 'gross') { r.banMode = 'gross'; r.gross = e.target.value; }
    else if (f === 'donGiaBan') { r.banMode = 'gia'; r.donGiaBan = parseNum(e.target.value); }
    else if (f === 'vcVN') {
      if (String(e.target.value).trim() === '') { r.vcVNManual = false; r.vcVN = ''; }
      else { r.vcVNManual = true; r.vcVN = parseNum(e.target.value); }
    }
    else if (f === 'vcMode') { r.vcMode = e.target.value; }
    else if (f === 'khach' || f === 'model' || f === 'dai' || f === 'rong' || f === 'cao' || f === 'kg') { r[f] = e.target.value; }
    else { r[f] = parseNum(e.target.value); }
    capNhatDongVC(i);
    capNhatTongVC();
  });
  $('vcBody').addEventListener('click', (e) => {
    if (!e.target.classList.contains('xoa-vc')) return;
    const i = +e.target.closest('tr').dataset.i;
    state2.rows.splice(i, 1);
    veBangGia();
  });
  $('btnThemDongVC').addEventListener('click', () => { state2.rows.push(dongVCMoi()); veBangGia(); });
  $('btnLuuBangGia').addEventListener('click', () => {
    localStorage.setItem(LS_BANGGIA, JSON.stringify(state2.rows));
    thongBao('Đã lưu bảng giá (' + state2.rows.length + ' dòng).');
  });
  $('btnVCDocx').addEventListener('click', xuatDocxBangGia);
  $('btnVCPdf').addEventListener('click', xuatPdfBangGia);
}

const LS_SIDEBAR = 'sidebarW';

// Thanh kéo chỉnh độ rộng sidebar (lưu localStorage để dùng lần sau)
function ganSplitter() {
  const splitter = $('splitter');
  const split = document.querySelector('.split');
  if (!splitter || !split) return;

  const datRong = (w) => document.documentElement.style.setProperty('--sidebar-w', w + 'px');

  // Khôi phục độ rộng đã lưu
  const luu = parseInt(localStorage.getItem(LS_SIDEBAR), 10);
  if (luu) datRong(luu);

  let dangKeo = false;
  const gioiHan = (w) => Math.max(360, Math.min(window.innerWidth * 0.72, w));

  splitter.addEventListener('mousedown', (e) => {
    dangKeo = true;
    split.classList.add('dragging');
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!dangKeo) return;
    datRong(gioiHan(e.clientX)); // sidebar bắt đầu từ mép trái => bề rộng = clientX
  });
  document.addEventListener('mouseup', () => {
    if (!dangKeo) return;
    dangKeo = false;
    split.classList.remove('dragging');
    const cur = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-w'), 10);
    if (cur) localStorage.setItem(LS_SIDEBAR, cur);
  });
  // Double-click splitter: reset về mặc định
  splitter.addEventListener('dblclick', () => {
    document.documentElement.style.removeProperty('--sidebar-w');
    localStorage.removeItem(LS_SIDEBAR);
  });
}

function init() {
  ganSplitter();

  // Tab
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.addEventListener('click', () => chuyenTab(b.dataset.tab));
  });

  // Đổi loại HĐ
  document.querySelectorAll('input[name="loai"]').forEach(r => {
    r.addEventListener('change', () => { if (r.checked) doiLoaiHopDong(r.value); });
  });

  // Input chung -> cập nhật realtime
  ['soHopDong','ngay','thang','nam','diaDiemKy','thueSuat',
   'b_tenCty','b_diaChi','b_daiDien','b_chucVu','b_mst','b_dienThoai','b_taiKhoan','b_nganHang']
    .forEach(id => $(id).addEventListener('input', capNhat));
  $('kemPhuLuc').addEventListener('change', capNhat);

  // Tùy chọn hiển thị: xem tách trang & đánh số trang
  $('xemTachTrang').addEventListener('change', (e) => {
    state.xemTachTrang = e.target.checked;
    veTachTrang();
  });
  $('danhSoTrang').addEventListener('change', (e) => {
    state.danhSoTrang = e.target.checked;
    capNhatStyleSoTrang();
    veTachTrang();
  });

  // Bảng động
  ganSuKienBang();
  $('btnThemDong').addEventListener('click', () => {
    state.hangHoa.push({ ten: '', dvt: 'Chiếc', soLuong: 1, donGia: 0 });
    veHangHoa(); veTongBox(); renderPreview();
  });
  $('btnThemDot').addEventListener('click', () => {
    state.cacDot.push({ phanTram: 0, moTa: '' });
    veDot(); veTongBox(); renderPreview();
  });
  $('btnResetDot').addEventListener('click', () => {
    state.cacDot = dotMacDinh(state.loai);
    veDot(); veTongBox(); renderPreview();
  });

  // Nút thao tác
  $('btnLuuNhap').addEventListener('click', luuNhap);
  $('btnPDF').addEventListener('click', xuatPDF);
  $('btnDOCX').addEventListener('click', xuatDocx);
  $('btnDanhSach').addEventListener('click', moDanhSach);
  ganSuKienDanhSach();

  // Bên A (tab 3)
  veLaiFormBenA();
  $('btnLuuBenA').addEventListener('click', luuBenA);
  $('btnResetBenA').addEventListener('click', () => {
    benA = Object.assign({}, benA_default);
    localStorage.removeItem(LS_BENA);
    veLaiFormBenA(); renderPreview();
    thongBao('Đã khôi phục Bên A mặc định.');
  });

  // Tab 2 — Tính giá nhập & bán
  initTab2();

  // Mobile: tính lại zoom trang khi xoay/đổi kích thước màn hình
  let rzTimer = null;
  window.addEventListener('resize', () => { clearTimeout(rzTimer); rzTimer = setTimeout(capNhatZoomMobile, 150); });

  // Vẽ lần đầu
  veLaiTatCa();
  capNhatZoomMobile();
}

document.addEventListener('DOMContentLoaded', init);
