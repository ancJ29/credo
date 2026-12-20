# Script 01: A new company signs up and sets itself up

**About 14 minutes.** This is how a company begins: it asks to join, credo's person approves it in the operator's console, and the owner opens the app for the first time.

**Needs before:** the copy running (see the [README](README.md)). Nothing else: this script makes its own company.

**Two windows.** Window A is the new owner's (the normal browser window). Window B is credo's person in the operator's console (a private window).

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| Company | `Vật liệu Hoa Phát Đạt` |
| Owner's full name | `Nguyễn Thị Hoa` |
| Phone (also her sign-in name) | `0912345678` |
| Password | `Hoa1234!` |

A second company is made in part C, with another name (`Vật liệu Minh Tâm`) and another phone (`0912345679`).

**Words to know.** The owner is the company's first person, code NV-001, shown as "Quản trị" (Admin). "Thiết lập công ty" (Set up your company) is the screen she sees first.

## Part A: the company asks

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | In window A, open http://localhost:3180/sign-up | The title "Đăng ký công ty của bạn" (Sign up your company), the line "Nhân viên Credo sẽ gọi cho bạn để xác nhận trước khi mở." and four boxes: "Tên công ty" (Company name), "Họ và tên của bạn" (Your full name), "Số điện thoại của bạn" (Your phone number), "Mật khẩu" (Password) | Both | [ ] | Note: |
| 2 | Type the company name in "Tên công ty" | A grey line "Đường dẫn: …" appears with an address made from the name, without accents and with hyphens, and a button "Đổi" (Change) | Both | [ ] | Note: |
| 3 | Fill the owner's name and the phone, and put the cursor in the still empty password box | Under the empty password box the rules for a password are shown ("Tối thiểu 8 ký tự gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt (@$!%\*?&)") | Both | [ ] | Note: |
| 4 | Type the weak password `abc` and press "Đăng ký" (Sign up) | A red message "Mật khẩu không đáp ứng yêu cầu độ mạnh." (The password does not meet the strength rule), and nothing is sent | Both | [ ] | Note: |
| 5 | Put the real password `Hoa1234!` in and press "Đăng ký" | The page "Đang chờ duyệt" (Waiting for approval) with the line "Credo sẽ gọi bạn. Được duyệt thì trang này tự mở." (Credo will call you. Once approved, this page opens by itself.) and the address of the company with a button "Sao chép đường dẫn" (Copy link) | Both | [ ] | Note: |

## Part B: credo's person approves

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 6 | In window B (private), open http://localhost:3180/operator and press "Đăng nhập bằng khóa truy cập" (Sign in with a passkey) | The operator's console opens on "Công ty" (Clients). This copy answers for the passkey; no device is asked | Both | [ ] | Note: |
| 7 | Look at the list of companies | A part "Đang chờ duyệt" (Waiting for approval) holds `Vật liệu Hoa Phát Đạt` with the contact's name and phone and the day it asked ("Liên hệ", "Ngày đăng ký"), and the buttons "Duyệt" (Approve) and "Từ chối" (Reject). A part "Đang hoạt động" (Active) holds the companies already working | Both | [ ] | Note: |
| 8 | Press "Từ chối" on the company, then in the question press "Giữ lại" (Keep it) | The question "Từ chối Vật liệu Hoa Phát Đạt?" says "Yêu cầu bị xóa, mã dùng lại được." (The request is deleted, the address can be used again). After "Giữ lại" the company is still waiting. Nothing is refused | Both | [ ] | Note: |
| 9 | Press "Duyệt" (Approve) | The question "Duyệt Vật liệu Hoa Phát Đạt?" with "Công ty mở ngay khi được duyệt." (The company opens as soon as it is approved) and two buttons, "Duyệt" and "Để sau" (Not now) | Both | [ ] | Note: |
| 10 | Press "Duyệt" in the question | A line "Vật liệu Hoa Phát Đạt đã được duyệt và mở tại địa chỉ của mình." and the company moves to "Đang hoạt động" | Both | [ ] | Note: |
| 11 | Press "Sao chép đường dẫn" (Copy link) on the company's row | "Đã sao chép đường dẫn đăng nhập của Vật liệu Hoa Phát Đạt." (the link is copied; credo sends no message by itself) | Both | [ ] | Note: |
| 12 | Credo's person can also add a company by hand: press "Thêm công ty" (Add client), type a code `thu-nghiem-1`, a name and an owner's name, then press "Tạo công ty" (Create client) | "Đã tạo công ty thành công" (Client created successfully), the "Đường dẫn đăng nhập" (Sign-in link), the sign-in name `root` and a "Mật khẩu khởi tạo" (Initial password) shown once. Do not close the page before you have seen the password | Both | [ ] | Note: |

## Part C: the owner's first minute

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 13 | Go back to window A and wait up to a minute | The waiting page opens by itself, with no sign-in. The app opens on "Thiết lập công ty" (Set up your company) | Both | [ ] | Note: |
| 14 | Read the first screen | Two ways on: set the company up now, or the button "Bỏ qua và tạo đơn hàng" (Skip and create an order). Three suggested departments: "Văn phòng" (Office), "Kho" (Warehouse), "Giao nhận" (Delivery), each with "Số nhân viên" (Number of staff) | Both | [ ] | Note: |
| 15 | Type 2 in "Số nhân viên" of "Văn phòng", 1 in "Kho" and 2 in "Giao nhận" | A total "Tổng cộng: 5" and a list "Sẽ tạo" (Will create) naming the departments and the codes, from the first to the last, with a line "Mã nhân viên: …" and a button "Đổi" for the codes' look | Both | [ ] | Note: |
| 16 | Press "Đổi" (Change) under the codes and type `NV` in the box "Chữ đầu" (First letters) | The examples under the box ("Bạn: …", "Nhân viên: … đến …") follow what you type. The letters may not hold accents: typing `NVĐ` shows "Mã chỉ dùng chữ không dấu A–Z, số và dấu gạch ngang. Ví dụ: NV thay cho NVĐ." | Both | [ ] | Note: |
| 17 | Press "Tạo 5 nhân viên" (Create 5 staff) | The staff list opens with the departments and five people named only by their code, each "Chưa nhập tên" (Name not entered). A line says "Nhập tên và gửi thông tin đăng nhập." and a button "Nhập tên nhanh" (Enter names quickly). The owner is the first person, "Quản trị" | Both | [ ] | Note: |
| 18 | Press "Nhập tên nhanh" and type a name in the first two boxes ("Tên của …"), then press "Lưu tên 2 người" (Save 2 names) | "Đã lưu tên 2 người." The two people now show their names in the list; the others stay "Chưa nhập tên" | Both | [ ] | Note: |
| 19 | Open the home page: "Trang chủ" (Home) | The page holds "Sắp có." (Coming soon.): the home page is blank for now. This is expected | Both | [ ] | Note: |
| 20 | Sign out (computer: the user button in the header, then "Đăng xuất"; phone: "Khác", then "Đăng xuất"), then sign in again at the company's address: name `0912345678`, password `Hoa1234!`, press "Đăng nhập" | The sign-in page shows "Quản trị: dùng số điện thoại đã đăng ký." (Admin: use the phone number you signed up with). After the sign-in the owner is back on the app | Both | [ ] | Note: |

## Part D: the other way in, for a second company

Repeat steps 1 to 5, 9, 10 and 13 with the second company (`Vật liệu Minh Tâm`, phone `0912345679`, password `Hoa1234!`), with window A in a **new private window** so that the first owner stays signed in apart. Then:

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 21 | On the first screen press "Bỏ qua và tạo đơn hàng" (Skip and create an order) | A new order opens ("Đơn hàng mới", New order). The app does not open on "Thiết lập công ty" again | Both | [ ] | Note: |
| 22 | Reload the page, then open "Trang chủ" and "Nhân viên" | The app does not offer the first setup by itself. In the staff list a grey line "Chưa có phòng ban." (There are no departments yet.) leads back to the setup with "Thiết lập" (Set up) and can be hidden with "Không hiện lại" (Don't show again) | Both | [ ] | Note: |
| 23 | Press "Thiết lập" | "Thiết lập công ty" opens again. The second button now reads "Để sau" (Later), not "Bỏ qua và tạo đơn hàng", and the owner is not counted among the people to make | Both | [ ] | Note: |

## What to leave as it is

Keep both companies: later scripts use the demo company `demo` ("Minh Phát"), not these two. The companies made here stay in the operator's list until you take the copy down with the "down" command of the [README](README.md).
