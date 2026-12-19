# Script 02: The staff

**About 15 minutes.** The owner adds a person, sends the sign-in details, signs the person in by a QR code, gives the person a password, narrows the person's rights, locks and unlocks the account, and deletes the test person. It also gives the driver of the later scripts a password.

**Needs before:** the copy running (see the [README](README.md)). It runs on the demo company `demo` ("Minh Phát").

**Two windows.** Window A is the owner: sign in at http://localhost:3180/login?client-code=demo as `root`, password `Demo1234!`. Window B is the new person (a private window).

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| The new person | `Phan Thanh Thử` |
| The new person's phone | `0907000111` |
| The person's password (step 19) | `Thu12345!` |
| The driver of the later scripts | `Võ Thanh Tùng`, code `EMP-0005` |
| The driver's password (step 33) | `Demo5678!` |

**Words to know.** "Quản trị" (Admin) is the owner. The staff code is also the person's sign-in name. A person who is "Đã khóa" (Locked) cannot sign in and keeps their history.

## Add a person and send the sign-in details

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | In window A, open "Nhân viên" (Staff) | The list "Nhân viên" with the demo company's people, a search box "Tìm tên, mã, SĐT" (Search name, code, phone) and the button "Thêm nhân viên" (Add employee) | Both | [ ] | Note: |
| 2 | Press "Thêm nhân viên" | The window "Thêm nhân viên" with the line "Chỉ cần tên. Các thông tin khác có thể bổ sung sau." (The name is enough. The rest can be added later.) and the boxes "Họ và tên" (Full name), "Mã nhân viên" (Staff code), "Số điện thoại" (Phone number) | Both | [ ] | Note: |
| 3 | Leave the name empty and press "Thêm nhân viên" | Nobody is added: the window stays open and the name box is marked as needed | Both | [ ] | Note: |
| 4 | Type the name `Phan Thanh Thử` and the phone `0907000111`, leave the code empty, press "Thêm nhân viên" | "Đã thêm nhân viên thành công" (Staff member added successfully), with "Tên đăng nhập" (Username, the new code) and a "Mật khẩu khởi tạo" (Initial password) shown once. Write the code down | Both | [ ] | Note: |
| 5 | Press "Mở hồ sơ" (Open profile) | The person's page, with the tabs "Hồ sơ" (Profile), "Đăng nhập" (Sign-in), "Quyền" (Permissions), "Lịch sử" (History) and the acts "Gửi thông tin đăng nhập", "Mã QR", "Đặt mật khẩu" | Both | [ ] | Note: |
| 6 | Press "Gửi thông tin đăng nhập" (Send sign-in details) | A window "Gửi thông tin đăng nhập cho Phan Thanh Thử" holds a message "Mời Phan Thanh Thử vào ứng dụng của Minh Phát:" with a link, and the line "Dùng được một lần, trong 3 ngày." (Works once, within 3 days.) | Both | [ ] | Note: |
| 7 | Press "Sao chép tin nhắn" (Copy the message) | The message is copied. Credo sends no email or text itself: the owner sends it by any chat app | Both | [ ] | Note: |
| 8 | Press "Gửi tin nhắn" (Send the message) | A phone's share sheet opens so that the message goes by Zalo or another app. A computer may offer none and says "Không mở được bảng chia sẻ. Hãy sao chép tin nhắn." (The share sheet cannot be opened. Copy the message.) | Ridge only | [ ] | Note: |
| 9 | Open the copied link in window B | The page "Đăng nhập vào Minh Phát" (Sign in to Minh Phát) with the line "Thông tin đăng nhập này dành cho một người và chỉ dùng được một lần." and the button "Vào ứng dụng" (Open the app) | Both | [ ] | Note: |
| 10 | Press "Vào ứng dụng" | The app opens, signed in as the new person; the header shows the person's name | Both | [ ] | Note: |
| 11 | In window B, open the same link again | "Thông tin đăng nhập này không còn dùng được" (This sign-in is no longer valid) and "Hãy nhắn người đã gửi để nhận thông tin đăng nhập mới." | Both | [ ] | Note: |

## A QR code and a password

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 12 | In window A, on the person's page, press "Mã QR" (QR code) | A window "Tạo mã đăng nhập" (Create a sign-in code) with a QR picture, "Mã có hiệu lực trong 15 phút và chỉ dùng được một lần." (valid for 15 minutes, once), the buttons "Sao chép mã QR" and a line "Đường dẫn trong mã QR" (QR sign-in link) | Both | [ ] | Note: |
| 13 | Ask for a new code in the same window (the act "Tạo mã mới", Generate new code), and answer the question "Mã mới sẽ hủy mã đang hiển thị. Tạo mã mới?" (A new code cancels the one shown. Make a new one?) with "Giữ mã này" (Keep this code) | The question appears and the code of step 12 stays | Both | [ ] | Note: |
| 14 | Copy the link under "Đường dẫn trong mã QR" and open it in window B (first sign out there: the user button, "Đăng xuất") | The page "Đang đăng nhập..." (Signing in...) and then the app, signed in as the new person | Both | [ ] | Note: |
| 15 | Open the same link a second time | "Mã QR không hợp lệ hoặc đã hết hạn" (The QR code is invalid or has expired) and a button "Đăng nhập bằng mật khẩu" (Sign in with a password) | Both | [ ] | Note: |
| 16 | Scan a QR code with a phone's camera: show the code of step 12 to a real phone | The phone opens the app signed in. The sign-in page's button "Dùng mã QR" (Use a QR code) reads a code with the phone's camera | Ridge only | [ ] | Note: |
| 17 | In window A, on the person's page, press "Đặt mật khẩu" (Set password) | A window with two ways, "Tự động tạo" (Generate) and "Tự nhập" (Enter manually) | Both | [ ] | Note: |
| 18 | Choose "Tự nhập", type `abc` in "Mật khẩu mới" and press "Đặt mật khẩu" | The rules show which are not met ("Ít nhất 8 ký tự", "Có chữ hoa", "Có chữ thường", "Có chữ số", "Có ký tự đặc biệt @$!%\*?&") and the password is refused: "Mật khẩu không đáp ứng yêu cầu độ mạnh." | Both | [ ] | Note: |
| 19 | Type `Thu12345!` in "Mật khẩu mới" and again in "Xác nhận mật khẩu mới" (Confirm the new password), then press "Đặt mật khẩu" | The password is set and the line "{name} sẽ bị đăng xuất khỏi mọi thiết bị." (the person is signed out of every device) was shown before the press | Both | [ ] | Note: |
| 20 | In window B (signed out), open http://localhost:3180/login?client-code=demo, type the new code and a wrong password, and press "Đăng nhập" (Sign in) | "Tên đăng nhập hoặc mật khẩu không chính xác." (The name or the password is wrong). Five wrong tries in a row make the name wait: "Quá nhiều lần thử sai. Vui lòng chờ … giây trước khi thử lại." (optional: it takes six presses) | Both | [ ] | Note: |
| 21 | In window B, type the new code and `Thu12345!` and press "Đăng nhập" | The app opens, signed in as the new person | Both | [ ] | Note: |
| 22 | In window B (signed in again as the new person), open "Khách hàng" (Customers) | The customers list with a button "Thêm khách hàng" (Add customer) | Both | [ ] | Note: |
| 23 | In window A, on the person's page, open the tab "Quyền" (Permissions) | The list "Quyền hạn được cấp" (Permissions granted), grouped by "Nhân viên", "Cài đặt", "Khách hàng", "Sản phẩm", "Đơn hàng", "Yêu cầu giao hàng". Each right has the choices "Kế thừa theo vai trò" (Inherit from role), "Cho phép" (Allow), "Từ chối" (Deny) | Both | [ ] | Note: |
| 24 | Under "Khách hàng" choose "Từ chối" for "Thêm khách hàng", then press "Lưu thay đổi" (Save changes) | The change is saved ("Đã cập nhật hồ sơ nhân viên.") and the right is marked as different from the company's | Both | [ ] | Note: |
| 25 | In window B, reload the page and open "Khách hàng" | The button "Thêm khách hàng" is gone. The list can still be read | Both | [ ] | Note: |
| 26 | In window A, put the right back to "Kế thừa theo vai trò" and save | The button is back in window B after a reload | Both | [ ] | Note: |
| 27 | Open the person's tab "Lịch sử" (History) | A line for each change made so far (the person made, the password, the right), with who made it and when | Both | [ ] | Note: |

## Lock, unlock and delete

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 28 | In window A, on the person's profile tab, open the part "Khu vực nguy hiểm" (Danger zone) and press "Khóa tài khoản nhân viên" (Lock staff account) | The question "Khóa tài khoản?" with "… bị đăng xuất khỏi mọi thiết bị ngay và không đăng nhập được nữa." and "Hồ sơ và lịch sử vẫn giữ; mở khóa lúc nào cũng được." | Both | [ ] | Note: |
| 29 | Press "Khóa tài khoản" | "Tài khoản đã khóa, không đăng nhập được. Mở khóa lúc nào cũng được." and the person is marked "Đã khóa" (Locked) in the staff list. Window B is signed out on its next press | Both | [ ] | Note: |
| 30 | In window B, try to sign in as the new person | The sign-in is refused: "Tên đăng nhập hoặc mật khẩu không chính xác." | Both | [ ] | Note: |
| 31 | In window A, press "Mở khóa tài khoản" (Unlock account) and confirm with the same words | The person signs in again at once with the old code and password | Both | [ ] | Note: |
| 32 | In the staff list, open the filter "Trạng thái" (Status) and choose "Đã khóa" | Only locked people are listed; locked people are last in the list otherwise ("Tài khoản đã khóa xếp cuối danh sách") | Both | [ ] | Note: |
| 33 | Open the driver `Võ Thanh Tùng` (search `EMP-0005`), press "Đặt mật khẩu", choose "Tự nhập", type `Demo5678!` twice and press "Đặt mật khẩu" | The password is set. Scripts 05 and 06 sign the driver in with the code `EMP-0005` and this password | Both | [ ] | Note: |
| 34 | Open the new person's page, press "Xóa nhân viên" (Delete staff member) in the danger zone | The question "Xóa nhân viên?" with "Không thể hoàn tác." (It cannot be undone) and a box "Nhập mã nhân viên để xác nhận xóa" (Type the staff code to confirm the deletion) | Both | [ ] | Note: |
| 35 | Type the code and press "Xóa nhân viên" | "Đã xóa nhân viên Phan Thanh Thử." The person is no longer in the staff list | Both | [ ] | Note: |

## On a phone

Do steps 1, 2, 4 to 6 and 12 at the phone width as well. On a phone the list has no top or bottom bar on a person's page: at its foot a dock holds "Quay lại" (Back), the kind's list and "Trang chủ" (Home).
