# Script 07: A company's own steps, colours and button names

**About 12 minutes.** The owner makes the order's life her own: she turns on the stock for orders, adds a step of her own after "Đã xác nhận", gives it a colour and the name of the button that leads to it, and sees it on an order. Then she goes back to credo's own steps.

**Needs before:** the copy running (see the [README](README.md)). It runs on the demo company `demo` ("Minh Phát"), signed in as `root` with the password `Demo1234!`. The product `Xi măng PCB40` has stock managed (script 03).

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| The step's name in Vietnamese | `Đã soạn hàng` |
| The step's name in English | `Packed` |
| The button's name in Vietnamese | `Soạn hàng xong` |
| The button's name in English | `Packed` |
| The test order | any customer, `Xi măng PCB40`, quantity `5` |

**Words to know.** A "bước" (step) is a state of an order or a delivery: "Nháp", "Mới", "Đã xác nhận", "Có hàng", "Đã gửi", "Đã giao", "Đã hủy" for an order, and "Đang chờ giao", "Đã giao", "Đã hủy" for a delivery request. A rule says "when the delivery reaches this step, the order moves to that one". By default one rule runs: a delivered request makes the order "Đã giao". A cancelled request leaves its order at its step, to be given again. Goods are "Giữ hàng" (set aside) or "Xuất kho" (out of the warehouse).

## Read the steps

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | Open "Cài đặt" (Settings) | The list of groups: "Thương hiệu" (Branding), "Ngôn ngữ" (Languages), "Nhân viên", "Đơn hàng", "Yêu cầu giao hàng", "Khách hàng", "Sản phẩm" and "Trạng thái và quy tắc" (Statuses and rules), each with a line of what it holds. On a phone: "Khác", then "Cài đặt" | Both | [ ] | Note: |
| 2 | Open "Trạng thái và quy tắc" | The steps of "Đơn hàng" (Orders) and of "Yêu cầu giao hàng" (Delivery requests), each with its colour, and the line "Đang dùng mặc định của Credo" (Using credo's own default). The rules are written in words, the ones that run by themselves beginning "Tự động, khi" (Automatically, when) | Both | [ ] | Note: |
| 3 | Open a step, for example "Đã xác nhận" ("Mở bước…") | Where it can go: "Chuyển được sang: …" and, where it has one, what the button that brings an order to it is called | Both | [ ] | Note: |

## Make a step of her own

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 4 | Press "Sửa" (Edit) | The page becomes a form: a choice "Giữ hàng và trừ kho theo đơn" (Set goods aside and take them out with the orders), and under each step a button "Thêm bước sau “…”" (Add a step after “…”) | Both | [ ] | Note: |
| 5 | Tick "Giữ hàng và trừ kho theo đơn" | The page says "Từ nay hàng được giữ và trừ kho theo đơn. Khi các đơn đang giao đã giao xong, hãy kiểm đếm lại tồn kho." (From now goods are set aside and taken out with orders. When the orders now out are delivered, count the stock again) | Both | [ ] | Note: |
| 6 | Press "Thêm bước sau “Đã xác nhận”" | A new step "Bước mới" (New step) marked "Mới" (New), with the boxes "Tên hiển thị tiếng Việt" and "Tên hiển thị tiếng Anh" (display names), "Tên nút tiếng Việt" and "Tên nút tiếng Anh" (button names), "Màu" (Colour) and "Màu nút" (Button colour) | Both | [ ] | Note: |
| 7 | Leave the names empty and press "Lưu thay đổi" (Save changes) | A message "Nhập tên cho bước mới trong “Đơn hàng”." (Type a name for the new step) and nothing is saved | Both | [ ] | Note: |
| 8 | Type the Vietnamese name `Đã soạn hàng`, the English name `Packed`, the Vietnamese button `Soạn hàng xong`, the English button `Packed` | The names show in the boxes. Under a name left empty, "Để trống một ô thì dùng tên ở ô kia." (A box left empty uses the name of the other) | Both | [ ] | Note: |
| 9 | Under "Màu" choose "Cam" (Orange). There are thirteen colours to choose from, "Xám", "Xanh lá", "Cam", "Đỏ" among them | The step's mark takes the colour. A step's colour shows wherever an order of this step shows | Both | [ ] | Note: |
| 10 | Under "Chuyển được sang" (Can go to) read where the new step may go | A list of the steps it can go on to, which can be narrowed. Where the step cannot be left (every way out unticked) the page refuses the save and says why: credo refuses a set that would stop orders | Both | [ ] | Note: |
| 11 | Name the same button on two steps of one kind, for example give "Đã soạn hàng" the button name "Xác nhận", and press "Lưu thay đổi" | "Tên nút “Xác nhận” dùng cho hai bước." (The button name is used for two steps). Put `Soạn hàng xong` back | Both | [ ] | Note: |
| 12 | Press "Lưu thay đổi" | "Đã lưu thay đổi thành công." (Saved). The step "Đã soạn hàng" is now in the list, after "Đã xác nhận", with its colour | Both | [ ] | Note: |
| 13 | Reload the page and open the step | The names, the colour and the button are kept | Both | [ ] | Note: |

## See it on an order

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 14 | Open the product `Xi măng PCB40` and note "Trong kho" and "Đang giữ cho đơn" | Two figures. Write them in your note | Both | [ ] | Note: |
| 15 | Write an order of `Xi măng PCB40` with the quantity `5` and give it to any driver for today (script 04, steps 2 to 7 and 14 to 16) | The order is "Mới" (press "Mới" before giving it). Its path ("Các bước của đơn", The order's steps) shows "Đã qua" (Passed) and "Chưa tới" (Still ahead) for each step, with "Đã soạn hàng" among those ahead | Both | [ ] | Note: |
| 16 | Open `Xi măng PCB40` again | "Đang giữ cho đơn" is 5 higher than before. Under "Đang giữ cho" (Held for) the order's number is written with "5" | Both | [ ] | Note: |
| 17 | Open the order again. Press the button `Soạn hàng xong` | The order becomes "Đã soạn hàng" in the colour you chose. The press was named `Soạn hàng xong`, the name you gave the button; where no name is given the button reads "Chuyển sang" and the step's name | Both | [ ] | Note: |
| 18 | Look at the order's list ("Đơn hàng") | The order's mark in the list is the same colour. The step's name is written in the language the app is in | Both | [ ] | Note: |
| 19 | Cancel the order ("Hủy đơn hàng", any reason) | "Đã hủy". "Đang giữ cho đơn" of `Xi măng PCB40` is back to the figure of step 14: a cancel gives the goods back | Both | [ ] | Note: |

## Go back to credo's own

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 20 | In "Trạng thái và quy tắc" press "Sửa", open the step `Đã soạn hàng` and press "Xóa bước" (Delete the step) | "Đã xóa bước “Đã soạn hàng”. Đơn hàng đang ở đây sẽ hiện là “Đã xác nhận”." (Orders at this step will show as the one before it) | Both | [ ] | Note: |
| 21 | Untick "Giữ hàng và trừ kho theo đơn" and press "Lưu thay đổi" | "Không giữ hàng theo đơn nữa. Hàng đang giữ được trả lại khi từng đơn được xử lý tiếp; hàng đã xuất kho không đổi." and "Đã lưu thay đổi thành công." The steps are credo's own again | Both | [ ] | Note: |
| 22 | Press "Dùng lại mặc định của Credo" (Use credo's default again) if it is offered | The line "Đang dùng mặc định của Credo" is back | Both | [ ] | Note: |

**On a phone** do steps 1, 2, 4 to 6, 12 and 17 as well: a step is opened with "Mở" and the rows fold away.

**Not on the local copy:** which groups of Settings a company sees is set by credo's people in the operator's console, not by the owner. If "Trạng thái và quy tắc" is not in the list, write it in the note: the company's group is hidden.
