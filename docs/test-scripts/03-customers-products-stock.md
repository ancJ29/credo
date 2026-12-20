# Script 03: Customers, products and the stock

**About 15 minutes.** The office adds a customer and a product, changes them, loads a list from an Excel file (on a computer), and counts and receives stock.

**Needs before:** the copy running (see the [README](README.md)). It runs on the demo company `demo` ("Minh Phát"), signed in as `root` with the password `Demo1234!`.

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| New customer | `Cửa hàng Thử Nghiệm`, phone `0908123456` |
| Its changed address | `5 Trần Hưng Đạo, Quận 1` |
| New product | `Gạch ống 4 lỗ`, unit `viên`, price `1500` |
| The product's changed price | `1800` |
| The Excel file's customers | `NK-901`, `NK-902`, `NK-903` |
| The product to count | `Xi măng PCB40` (code `VT-001`, unit "bao") |

**Words to know.** A customer or a product has a code; leave it empty and credo makes one. Prices are whole đồng. A product that is "Quản lý tồn kho" (Stock managed) holds two figures: "Trong kho" (In the warehouse), goods set aside included, and "Đang giữ cho đơn" (Held for orders), the part set aside for orders.

## Customers

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | Open "Khách hàng" (Customers) | The list of customers with a search box "Tìm tên, mã, điện thoại, địa chỉ" and the button "Thêm khách hàng" (Add customer). The demo's customers, for example `Cửa hàng Vật liệu Hưng Thịnh` (KH-001), are in it | Both | [ ] | Note: |
| 2 | Press "Thêm khách hàng" | The window "Tạo khách hàng mới" (Create a customer) with "Chỉ cần tên. Các thông tin khác có thể bổ sung sau." | Both | [ ] | Note: |
| 3 | Press "Tạo khách hàng" (Create customer) with the name empty | Nobody is created: "Vui lòng nhập tên khách hàng." (Please enter the customer's name) | Both | [ ] | Note: |
| 4 | Type the name `Cửa hàng Thử Nghiệm` and, in the phone box, `123`. Press "Tạo khách hàng" | The phone is refused: "Số điện thoại gồm 10 hoặc 11 chữ số, bắt đầu bằng 0." | Both | [ ] | Note: |
| 5 | Put `0908123456` in the phone box and press "Tạo khách hàng" | The window closes and the customer is in the list, with a code made by credo | Both | [ ] | Note: |
| 6 | Type `Thử Nghiệm` in the search box | Only the new customer remains. Clear the box ("Bỏ chữ đã nhập") and the whole list is back | Both | [ ] | Note: |
| 7 | Open the customer. Press "Sửa" (Edit), type the address `5 Trần Hưng Đạo, Quận 1` and press "Lưu thay đổi" (Save changes) | "Đã cập nhật thông tin khách hàng." (Customer updated). The address shows in the page | Both | [ ] | Note: |
| 8 | Open the customer's page again after a reload | The address and the phone are kept | Both | [ ] | Note: |

## Products

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 9 | Open "Sản phẩm" (Products) | The list of products with a search box "Tìm tên, mã, đơn vị tính" and the button "Thêm sản phẩm" (Add product). `Xi măng PCB40` (VT-001) is in it | Both | [ ] | Note: |
| 10 | Press "Thêm sản phẩm" | The window "Tạo sản phẩm mới" (Create a product) with "Chỉ cần tên và giá. Các thông tin khác có thể bổ sung sau." (The name and the price are enough.) | Both | [ ] | Note: |
| 11 | Type the name `Gạch ống 4 lỗ`, the unit `viên` (the box proposes "cái"), the price `1500` ("Đơn giá (VNĐ)"), and press "Tạo sản phẩm" (Create product) | The product is in the list with "1.500 / viên" or the price as the app writes whole đồng | Both | [ ] | Note: |
| 12 | Try a product with the price `0` or a word as price | The price is refused: "Giá phải là số nguyên dương tính bằng VNĐ." (The price must be a whole positive number in đồng) | Both | [ ] | Note: |
| 13 | Open the new product. Press "Sửa", change the price to `1800`, press "Lưu thay đổi" | "Đã cập nhật thông tin sản phẩm." The price reads 1.800 | Both | [ ] | Note: |
| 14 | Open the product's part "Quản lý tồn kho" (Stock managed) | The two figures "Trong kho" and "Đang giữ cho đơn", the buttons "Kiểm đếm" (Count stock) and "Nhập hàng" (Goods received), and the line "Chưa có thay đổi nào trong 30 ngày qua." (No change in the last 30 days) | Both | [ ] | Note: |

## Load a list from Excel (a computer only)

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 15 | On "Khách hàng" look for the button "Nhập từ Excel" (Import from Excel) | The button is drawn at the computer width. On a phone it is not drawn: the import is a computer's act | Computer | [ ] | Note: |
| 16 | On a phone, open "Khách hàng" | There is no button "Nhập từ Excel" | Phone | [ ] | Note: |
| 17 | Press "Nhập từ Excel" | The page "Nhập danh sách khách hàng từ Excel", the line "Chưa lưu gì cho đến khi bạn xác nhận nhập." and the button "Tải tệp mẫu Excel" (Download the Excel template) | Computer | [ ] | Note: |
| 18 | Press "Tải tệp mẫu Excel". Open the file in Excel or a spreadsheet program | A file with the columns "Mã" (Code), "Tên" (Name), "Số điện thoại", "Địa chỉ", "Ghi chú", sample rows and a sheet "Hướng dẫn các cột" (Guide to the columns) | Computer | [ ] | Note: |
| 19 | Replace the sample rows with three customers: codes `NK-901`, `NK-902`, `NK-903`, any names, phones as texts so the first 0 stays. Save as `.xlsx` or "CSV UTF-8" | A file of three rows | Computer | [ ] | Note: |
| 20 | Choose the file in "Tệp Excel" and press "Đọc tệp" (Read the file) | A table "Kiểm tra dữ liệu nhập" (Check the data to import) with "3 dòng sẵn sàng, 0 dòng lỗi." (3 rows ready, 0 rows with errors) and each row "Hợp lệ" (Valid). Nothing is saved yet | Computer | [ ] | Note: |
| 21 | Change one row's code to `KH-001` in the file, choose "Chọn tệp khác" (Choose another file) and read it | That row is marked with "Mã “KH-001” đã tồn tại trong danh sách." (The code already exists in the list) and the count reads "2 dòng sẵn sàng, 1 dòng lỗi." | Computer | [ ] | Note: |
| 22 | Put the code back, read the file again and press "Nhập 3 khách hàng" (Import 3 customers) | "Đã nhập thành công 3 khách hàng." and the three are in the list | Computer | [ ] | Note: |
| 23 | Do the same on "Sản phẩm" with a file of one product (columns "Mã", "Tên", "Đơn vị tính", "Đơn giá (VNĐ)", "Quản lý tồn kho" with `Có` or `Không`) | "Nhập danh sách sản phẩm từ Excel", the check table, "Nhập 1 sản phẩm" and "Đã nhập thành công 1 sản phẩm." | Computer | [ ] | Note: |

## The stock

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 24 | Open the product `Xi măng PCB40` and read "Trong kho" and "Đang giữ cho đơn". Write both figures in your note | Two figures. A figure below zero is shown in red, as it is: it means more went out than was counted | Both | [ ] | Note: |
| 25 | Press "Kiểm đếm" (Count stock) | A box "Số đếm được (bao)" (Counted), the line "Đếm cả … bao đang giữ cho đơn, kể cả hàng đã chất lên xe." where goods are held, and the buttons "Hủy" (Cancel) and "Lưu số đếm" (Save the count) | Both | [ ] | Note: |
| 26 | Type `-5` or `abc` and press "Lưu số đếm" | "Nhập một số từ 0, tối đa ba chữ số thập phân." (Enter a number from 0, at most three decimals) | Both | [ ] | Note: |
| 27 | Type `200` and press "Lưu số đếm" | "Trong kho" reads 200, and under "Thay đổi trong 30 ngày qua" (Changes in the last 30 days) a line says counted 200 with who counted and when | Both | [ ] | Note: |
| 28 | Press "Nhập hàng" (Goods received), type `50` in "Số lượng nhập (bao)" and press "Lưu hàng đã nhập" (Save goods received) | "Trong kho" reads 250 and a line "nhập hàng 50, trong kho còn 250" (goods received 50, 250 left) is in the changes | Both | [ ] | Note: |
| 29 | Press "Nhập hàng", type `0` and press "Lưu hàng đã nhập" | "Nhập một số lớn hơn 0, tối đa ba chữ số thập phân." (Enter a number above 0) | Both | [ ] | Note: |
| 30 | Optional. Open the product `Gạch ống 4 lỗ` in two windows, both signed in as `root` (one of them private). In window 1 press "Kiểm đếm" and type `7` but do not save. In window 2 count `10` and save. Back in window 1, press "Lưu số đếm" | Window 1 is refused: "Tồn kho đã thay đổi khi bạn đang nhập: nay trong kho còn 10 viên. Hãy kiểm tra lại rồi lưu." (The stock changed while you typed.) Nothing is overwritten | Computer | [ ] | Note: |

## Delete

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 31 | Open `Cửa hàng Thử Nghiệm`, open the part "Khu vực nguy hiểm" (Danger zone) and press "Xóa khách hàng" (Delete customer) | The question "Xóa Cửa hàng Thử Nghiệm?" with "Không thể hoàn tác. Các đơn hàng đã lập vẫn giữ thông tin như lúc lập." (It cannot be undone. Orders already made keep their information) | Both | [ ] | Note: |
| 32 | Press "Xóa" | "Đã xóa Cửa hàng Thử Nghiệm." and the customer is out of the list | Both | [ ] | Note: |

Keep `Gạch ống 4 lỗ` and `Xi măng PCB40`: script 04 uses `Xi măng PCB40` and the customers `Cửa hàng Vật liệu Hưng Thịnh` (KH-001) and `Công ty Xây dựng An Phú` (KH-002).
