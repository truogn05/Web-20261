/* BÀI B — VIẾT CODE: Lọc tin và đăng tin nhanh (news.html)
   Viết code theo đặc tả.
   Không sửa news.html, không sửa css; chỉ viết JavaScript trong file này. */

// ---------- ĐÃ CHO SẴN (không sửa) ----------
// Chặn việc gửi form tìm kiếm khi nhấn Enter, để trang không bị tải lại.
document.querySelector("#searchbar form").addEventListener("submit", (e) => e.preventDefault());

// ---------- PHẦN BẠN VIẾT ----------

const oTimKiem = document.getElementById("o-tim-kiem");
const ds = document.getElementById("list");
const boDem = document.getElementById("bo-dem");
const khongThay = document.getElementById("khong-thay");
const oTieuDe = document.getElementById("tin-tieu-de");
const oNoiDung = document.getElementById("tin-noi-dung");
const nutDang = document.getElementById("nut-dang");
const baoLoi = document.getElementById("bao-loi");

// Hàm kiểm tra một mục tin tức có khớp với từ khoá không
function khopTin(muc, tuKhoa) {
	const h3 = muc.querySelector("h3");
	const p = muc.querySelector("p");
	const vanBan = ((h3 ? h3.textContent : "") + " " + (p ? p.textContent : "")).toLowerCase();
	return vanBan.includes(tuKhoa.toLowerCase());
}

// F1, F2, F3: Hàm cập nhật bộ đếm, lọc tin và thông báo không tìm thấy
function capNhatLoc() {
	const tuKhoa = oTimKiem.value;
	const cacMuc = Array.from(ds.querySelectorAll("li"));
	let soHien = 0;

	for (const muc of cacMuc) {
		const hopLe = tuKhoa === "" || khopTin(muc, tuKhoa);
		if (hopLe) {
			muc.classList.remove("an");
			soHien++;
		} else {
			muc.classList.add("an");
		}
	}

	// F1. Cập nhật bộ đếm
	boDem.textContent = `Đang hiển thị ${soHien}/${cacMuc.length} tin`;

	// F3. Cập nhật thông báo không tìm thấy
	if (soHien === 0) {
		khongThay.classList.remove("an");
		khongThay.textContent = `Không tìm thấy tin nào cho "${tuKhoa}"`;
	} else {
		khongThay.classList.add("an");
	}
}

// Cập nhật bộ đếm ngay khi trang tải xong
capNhatLoc();

// F2. Lọc tin khi gõ vào #o-tim-kiem (sự kiện keyup)
oTimKiem.addEventListener("keyup", capNhatLoc);

// F4. Nút "Read more >>" / "Thu gọn <<" — MỘT trình lắng nghe đặt trên #list
ds.addEventListener("click", (e) => {
	const nut = e.target.closest(".more");
	if (!nut || !ds.contains(nut)) {
		return;
	}

	const muc = nut.closest("li");
	if (!muc) {
		return;
	}

	const doan = muc.querySelector("p");
	if (!doan) {
		return;
	}

	if (doan.classList.contains("day-du")) {
		doan.classList.remove("day-du");
		nut.textContent = "Read more >>";
	} else {
		doan.classList.add("day-du");
		nut.textContent = "Thu gọn <<";
	}
});

// F5. Nút #nut-dang: kiểm tra dữ liệu, tạo <li> mới, chèn vào đầu #list
nutDang.addEventListener("click", () => {
	const tieuDe = oTieuDe.value.trim();
	const noiDung = oNoiDung.value.trim();

	if (tieuDe === "" || noiDung === "") {
		baoLoi.textContent = "Vui lòng nhập đủ tiêu đề và nội dung.";
		return;
	}

	const mucMoi = document.createElement("li");

	const spanTime = document.createElement("span");
	spanTime.className = "time";
	spanTime.textContent = homNay();

	const h3 = document.createElement("h3");
	h3.textContent = tieuDe;

	const p = document.createElement("p");
	p.textContent = noiDung;

	const nutMore = document.createElement("button");
	nutMore.type = "button";
	nutMore.className = "more";
	nutMore.textContent = "Read more >>";

	mucMoi.append(spanTime, h3, p, nutMore);
	ds.prepend(mucMoi);

	// Xoá trắng hai ô nhập và xoá thông báo lỗi
	oTieuDe.value = "";
	oNoiDung.value = "";
	baoLoi.textContent = "";

	// Cập nhật lại bộ lọc để tin mới tuân theo ô tìm kiếm và cập nhật bộ đếm
	capNhatLoc();
});
