# Script 08: Settings and your own account

**About 10 minutes.** The owner gives the company its look (colour, name), changes the code of its orders, and switches the app's language. Then a person looks after their own account: text size on a phone, password, sign-out.

**Needs before:** the copy running (see the [README](README.md)), and script 02, step 33 (the driver `EMP-0005` has the password `Demo5678!`). The company is the demo company `demo` ("Minh Phát"), the owner signed in as `root` with the password `Demo1234!`.

**Do not change `root`'s password on the local copy.** The README names it, and the next start would not match. This script changes the driver's password instead and puts it back.

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| The colour to try | "Ngọc lục bảo" (Emerald); the company's own colour is put back at the end |
| The prefix of an order's code | `TN` |
| The driver | code `EMP-0005`, password `Demo5678!`, then `Demo9012!` and back |

## The company's look

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | In "Cài đặt" (Settings) open "Thương hiệu" (Branding) | The company's name ("Tên công ty"), its logo, "Bảng màu" (Palette) with swatches ("Xám thép", "Ngọc lục bảo", "Đỏ gạch", "Đồng thanh", "Tím mận", "Chàm"), a box "Hoặc nhập mã màu" (Or type a colour code), "Thanh tiêu đề trắng" (White header bar), "Menu bên trắng" (White side menu) and a preview "Xem trước" | Both | [ ] | Note: |
| 2 | Write down the colour that is chosen now. Choose "Ngọc lục bảo" | The preview takes the colour. The mark "● Chưa lưu" (Not saved) and "Hoàn tác" (Undo) appear; the bar says how many changes are not saved | Both | [ ] | Note: |
| 3 | Press "Lưu thay đổi" (Save changes) | "Đã lưu cài đặt thành công. Thay đổi đã được áp dụng trên mọi màn hình." (Saved. The change is on every screen) and the mark "✓ Đã lưu". The header, the buttons and the menu of the whole app follow the colour | Both | [ ] | Note: |
| 4 | Type a wrong colour code such as `xyz` in "Hoặc nhập mã màu" | "Nhập màu thương hiệu theo định dạng #rrggbb." (Type the colour as #rrggbb) and the save is refused | Both | [ ] | Note: |
| 5 | Empty "Tên công ty" and press "Lưu thay đổi" | "Vui lòng nhập tên công ty trước khi lưu." (Please type the company's name before saving) | Both | [ ] | Note: |
| 6 | Press "Tạo bộ logo" (Make a set of logos), type one letter and press "Dùng bộ logo này" (Use this set of logos) | A logo is drawn in the company's colour from the letter. "Các ảnh hiện có của công ty sẽ được thay bằng bộ logo này." (The company's pictures are replaced) is said before | Both | [ ] | Note: |
| 7 | Put the first colour back and save | "✓ Đã lưu" and the first colour is back everywhere | Both | [ ] | Note: |
| 8 | Open a second window signed in as `root`. In window 1 change the colour and save; in window 2, change the name and press "Lưu thay đổi" | Window 2 is told "Cài đặt đã được cập nhật từ phiên khác. Thay đổi của bạn chưa được lưu." with "Tải cài đặt mới nhất" (Load the latest settings). Put the colour back after | Computer | [ ] | Note: |

## The code of orders

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 9 | In "Cài đặt" open "Đơn hàng" (Orders) | The page "Mã đơn hàng" (Order codes) with the boxes "Tiền tố" (Prefix) and "Số chữ số" (Digits) and the lines "Ngày tạo luôn nằm trong mã; số thứ tự bắt đầu lại từ 1 mỗi ngày." (The day is always in the code; the number starts at 1 each day) and "Mã đầu tiên hôm nay: …" (The first code today) | Both | [ ] | Note: |
| 10 | Type `TN` as the prefix | The example "Mã đầu tiên hôm nay" follows what you type, with `TN` and today's day | Both | [ ] | Note: |
| 11 | Open "Yêu cầu giao hàng" in Settings and type `TN` as its prefix too | "Tiền tố này đang dùng cho …" (This prefix is used for …): two kinds of record cannot share a prefix | Both | [ ] | Note: |
| 12 | Save the order prefix `TN` and write a new draft order | The new order's number begins `TN-` and the day. Orders made before keep their old codes | Both | [ ] | Note: |
| 13 | Put the prefix back to what it was, and save | The next order is numbered as before | Both | [ ] | Note: |

## Language and text size

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 14 | In "Cài đặt" open "Ngôn ngữ" (Languages) | "Ngôn ngữ đang dùng" (Languages in use) with Tiếng Việt and English, and "Ngôn ngữ mặc định" (Default language). Vietnamese is always on: "Mặc định, không tắt được." (The default, it cannot be switched off) | Both | [ ] | Note: |
| 15 | Switch the language: the language menu in the header ("Ngôn ngữ") | Every word of the app changes to English: "Orders", "Customers", "Settings", the buttons and the messages | Computer | [ ] | Note: |
| 16 | Switch the language: "Khác" (More), then the row "Ngôn ngữ" | The same in English. The row is only there when the company uses two languages | Phone | [ ] | Note: |
| 17 | Switch back to Vietnamese. Reload the page | The language is kept | Both | [ ] | Note: |
| 18 | In "Khác" press "Cỡ chữ" (Text size) and choose "Lớn" (Large), then "Rất lớn" (Larger), then "Thường" (Normal) | The text of the whole app grows and shrinks at once. It is a phone's setting kept on this device: on a computer the row is not there | Phone | [ ] | Note: |
| 19 | Look for "Cỡ chữ" at the computer width | It is not offered | Computer | [ ] | Note: |

## Your own account

Use a private window signed in as `EMP-0005` with the password `Demo5678!`.

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 20 | Open "Đổi mật khẩu" (Change password): the header's user button on a computer, "Khác" on a phone | The page with "Mật khẩu hiện tại" (Current password), "Mật khẩu mới" (New password), "Nhập lại mật khẩu mới" (Repeat the new password) and "Cập nhật mật khẩu" (Update the password), and "Các thiết bị khác sẽ bị đăng xuất." (Other devices will be signed out) | Both | [ ] | Note: |
| 21 | Type a wrong current password and press "Cập nhật mật khẩu" | "Mật khẩu hiện tại không chính xác. Chưa có gì thay đổi." (The current password is wrong. Nothing has changed) | Both | [ ] | Note: |
| 22 | Type the right current password, `abc` as the new one twice | "Mật khẩu mới không đáp ứng yêu cầu bảo mật." (The new password does not meet the strength rule) | Both | [ ] | Note: |
| 23 | Type `Demo9012!` and, in the box to repeat it, `Demo9013!` | "Mật khẩu mới nhập lại không khớp." (The repeated password does not match) | Both | [ ] | Note: |
| 24 | Type `Demo9012!` twice and press "Cập nhật mật khẩu" | "Đã đổi mật khẩu thành công. Mọi thiết bị khác đã được đăng xuất." (The password is changed. Every other device was signed out) | Both | [ ] | Note: |
| 25 | Sign out ("Đăng xuất") and sign in with `Demo9012!` | The app opens. The old password `Demo5678!` is refused: "Tên đăng nhập hoặc mật khẩu không chính xác." | Both | [ ] | Note: |
| 26 | Change it back to `Demo5678!` the same way | "Đã đổi mật khẩu thành công." Scripts 05 and 06 work with the password as before | Both | [ ] | Note: |
| 27 | Open "Khóa truy cập" (Passkey) from the same menu and press "Thêm khóa truy cập" (Add a passkey) | A passkey is a sign-in by fingerprint, face or the device's PIN. It needs a real device, so the step is tried on ridge. Here, only read that the page "Thêm khóa truy cập" opens and explains it in the words "Khóa truy cập cho phép bạn đăng nhập bằng khuôn mặt, vân tay hoặc mã PIN của thiết bị." | Ridge only | [ ] | Note: |
| 28 | Look at the foot of the menu | "Phiên bản …" (Version …) with a short code of the build; give it in a report of a fault | Both | [ ] | Note: |
