# Script 04: Orders

**About 15 minutes.** The office writes an order, saves it as a draft, changes it, gives it to a driver for a day, moves the day, and cancels an order. It leaves three deliveries for the driver to work on in script 05.

**Needs before:** script 02, step 33 (the driver `Võ Thanh Tùng`, code `EMP-0005`, has the password `Demo5678!`). The copy runs on the demo company `demo` ("Minh Phát"), signed in as `root` with the password `Demo1234!`.

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| Customers | `Cửa hàng Vật liệu Hưng Thịnh` (KH-001), `Công ty Xây dựng An Phú` (KH-002) |
| Products | `Xi măng PCB40` (VT-001, 95.000 đ a bao), `Phí giao hàng theo chuyến` (DV-001, 150.000 đ a chuyến) |
| The driver | `Võ Thanh Tùng` (EMP-0005) |
| The day | today, the day the delivery box proposes |

**The three orders.** Order A is the one that is delivered with a photo in script 05. Order B is the one that cannot be delivered in script 05. Order C is moved to tomorrow, then cancelled by the office; the driver sees it among the ones not delivered.

**Words to know.** An order is numbered by its day, for example `DH-261219-001`. A delivery note is `GH-` and the day, for example `GH-261219-001`. An order is "Nháp" (Draft), then "Mới" (New) when the draft's first button "Chốt đơn" (Place order) is pressed, then "Đã xác nhận" (Confirmed), "Có hàng" (In stock) and "Đã gửi" (Shipped) by the buttons "Xác nhận", "Có hàng" and "Gửi hàng", then "Đã giao" (Delivered), or "Đã hủy" (Cancelled). Each state has its own colour: grey, blue, cyan, teal, orange, green and red. Giving an order to a driver is its own button, "Giao đơn này", pressed at any of the steps from "Mới" to "Đã gửi".

## Write an order, and save it as a draft

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | Open "Đơn hàng" (Orders) | The list of orders with a search box "Tìm mã đơn, khách hàng, tài xế" and the button "Tạo đơn hàng" (Create order) | Both | [ ] | Note: |
| 2 | Press "Tạo đơn hàng" | The page "Đơn hàng mới" (New order) with the boxes "Khách hàng" (Customer, "Tên hoặc số điện thoại") and "Sản phẩm" (Product, "Tên sản phẩm") and the line "Chưa có sản phẩm nào. Chọn sản phẩm và số lượng để thêm vào đơn." | Both | [ ] | Note: |
| 3 | In "Khách hàng" type `Hưng Thịnh` and choose `Cửa hàng Vật liệu Hưng Thịnh` | The customer is chosen and shows with its phone and address | Both | [ ] | Note: |
| 4 | Type `Xi măng` in "Sản phẩm", choose `Xi măng PCB40`, type `10` in "Số lượng" (Quantity) and press "Thêm vào đơn" (Add to the order) | A line "Xi măng PCB40", 10 bao, "Đơn giá" 95.000, "Thành tiền" 950.000 and a total "Tổng tiền" 950.000 | Both | [ ] | Note: |
| 5 | Type `0` in "Số lượng" and look at the box | "Số lượng chưa đúng. Ví dụ: 2,5" (The quantity is not right) | Both | [ ] | Note: |
| 6 | Add `Phí giao hàng theo chuyến` with the quantity `1` | A second line of 150.000 đ and the total 1.100.000 | Both | [ ] | Note: |
| 7 | Press "Lưu nháp" (Save draft) | "Đã lưu đơn hàng." (Order saved). The order has a number `DH-` and today's day, the state "Nháp" (Draft), and the prices of the lines as they are now. Write the number down: this is order A | Both | [ ] | Note: |
| 8 | In the draft, change the quantity of "Xi măng PCB40" to `12` and press "Lưu nháp" | The line reads 12 bao, 1.140.000 đ, and the total 1.290.000 đ | Both | [ ] | Note: |
| 9 | In "Ghi chú cho kho và tài xế" (Note for the warehouse and the driver) type `Gọi trước khi giao` and save | The note is kept and shows "Ghi chú: Gọi trước khi giao" | Both | [ ] | Note: |

## Add a customer and a product inside an order

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 10 | Press "Tạo đơn hàng" again. In "Khách hàng" type `Cửa hàng Mới Tinh` (a name that is not in the list) | The list offers "Thêm “Cửa hàng Mới Tinh”" (Add this name) | Both | [ ] | Note: |
| 11 | Press "Thêm “Cửa hàng Mới Tinh”" | The window "Tạo khách hàng mới" opens, with the name already typed. Type the phone `0908765432` and press "Tạo khách hàng" | The customer is chosen in the order | Both | [ ] | Note: |
| 12 | In "Sản phẩm" type `Cát xây dựng`, press "Thêm “Cát xây dựng”", type the price `250000` and the unit `khối` and press "Tạo sản phẩm" | The product is chosen in the order, and is now in the product list too | Both | [ ] | Note: |
| 13 | Type the quantity `3`, press "Thêm vào đơn" and then "Lưu nháp" | The draft is saved, with the line of 750.000 đ. This is order B | Both | [ ] | Note: |

## Give an order to a driver

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 14 | Open order A from the list. Press "Chốt đơn": the order is "Mới" (blue) and nothing goes to a driver yet. Then press "Giao đơn này" (Deliver this order) | A window ("Giao đơn này") with "Chọn tài xế" (Assign driver) and "Ngày giao hàng" (Delivery date). On a computer it is a part of the page; on a phone it is a window over it | Both | [ ] | Note: |
| 15 | Open the list of drivers | The people who may deliver, the owner always among them, and at its foot "Thêm nhân viên" (Add employee) for the owner. A person who has not the right to deliver is not offered | Both | [ ] | Note: |
| 16 | Choose `Võ Thanh Tùng`, leave the day as proposed, press "Giao" (Deliver) | "Đã xác nhận đơn hàng. Đã tạo phiếu giao hàng GH-…" (The order is confirmed. A delivery note is made). The order stays "Mới" and its lines can no longer be changed. Write the request's number down: this is request A | Both | [ ] | Note: |
| 17 | Look at the order's part "Phiếu giao hàng" (Delivery note) | The number, the driver, the day, and "Tiền cần thu" (Amount to collect) equal to the order's total | Both | [ ] | Note: |
| 18 | Open order B and give it to `Võ Thanh Tùng` for the same day, the same way | Request B is made. Order B is "Mới" (press "Chốt đơn" first, then "Giao đơn này") | Both | [ ] | Note: |
| 19 | Write a third order, C: customer `Công ty Xây dựng An Phú`, product `Xi măng PCB40`, quantity `4`, "Lưu nháp", then press "Chốt đơn" and give it to `Võ Thanh Tùng` for today | Request C is made | Both | [ ] | Note: |
| 20 | Open "Đơn hàng" and look at the list | Orders A, B and C appear with their state, customer, total and driver. A search for the driver's name or an order's number finds them | Both | [ ] | Note: |

## Move the day, correct, and cancel

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 21 | Open order C. Beside the delivery day, under "Thông tin" (on a phone, open the days' row first), press the pencil "Đổi ngày giao" (Change delivery day), type tomorrow's day in "Ngày giao mới" (New delivery day) and press "Lưu" (Save). Then do it again with today's day | The window closes and "Đã đổi ngày giao sang …" (The delivery day is changed) shows each time, the request on tomorrow's day and then on today's. A day typed after the last one the box takes says "Ngày này sau …" (This day is after …) | Both | [ ] | Note: |
| 22 | On order B, press "Sửa đơn" (Correct the order), change a quantity and press "Lưu thay đổi" | The order and its waiting delivery change together. "Đơn vừa được sửa lúc …" (The order was corrected at …) is shown for the one who acts next | Both | [ ] | Note: |
| 23 | Open order C. Press "Hủy" (Cancel the order; it was "Hủy đơn hàng") (on a phone, open the row "Khu vực nguy hiểm" first) | The question "Vì sao hủy?" (Why cancel?) with the reasons "Khách đổi ý" (The customer changed their mind), "Khách không nhận" (The customer refused it), "Hết hàng" (Out of stock), "Khách vắng" (The customer was not there), "Sai địa chỉ" (Wrong address) and "Lý do khác" (Another reason), and "Phiếu giao hàng của đơn cũng bị hủy." (The order's delivery note is cancelled too) | Both | [ ] | Note: |
| 24 | Choose "Khách đổi ý" and press "Đồng ý, hủy đơn …" (Yes, cancel order …); the button on the order is now "Hủy" | "Đã hủy đơn hàng." The order is "Đã hủy" (Cancelled), "Lý do: Khách đổi ý" is written, and it cannot be edited again; its request is cancelled too | Both | [ ] | Note: |
| 25 | Create a draft D (any customer and product) and cancel it the same way | The order is "Đã hủy"; a draft can be cancelled too | Both | [ ] | Note: |
| 26 | Open request C from the order's page | "Phiếu giao hàng đã được hủy." and the order of C is cancelled, so it cannot be given again | Both | [ ] | Note: |

## Two people at once

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 27 | Optional. Open the same draft of order D in two windows signed in as `root` (one private), change the quantity in both, save in the first and then in the second | The second is told "Đơn hàng đã được cập nhật từ phiên khác. Thay đổi của bạn chưa được lưu." (The order was updated from another session. Your change is not saved) with a button "Xem bản cập nhật mới" (Show the update). Nothing is overwritten | Computer | [ ] | Note: |

## On a phone

Do steps 1 to 4, 7, 14 and 16 to 19 at the phone width. On a phone "Chốt đơn" is the first act under a draft's card and "Giao đơn này" opens a window; the list of drivers is a list in the window; the bottom bar holds "Trang chủ", pages and "Khác".

**What it leaves:** orders A, B and C and requests A and B for `Võ Thanh Tùng` today, request C cancelled. Script 05 uses A (delivered), B (not delivered) and C (the one the office cancelled).
