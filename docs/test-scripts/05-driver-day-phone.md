# Script 05: The driver's day, on a phone

**About 12 minutes.** A driver signs in on a phone, reads the day's deliveries, opens one, calls the customer, takes the photo and reports it delivered, reports another one not delivered, and sees one the office cancelled. The office then reads the photo.

**Needs before:** script 04 (orders A, B and C given to `Võ Thanh Tùng` today, C cancelled) and script 02, step 33 (the driver's password).

**Two windows.** Window D is the driver's: a **private window** with the browser's device mode on at **390 wide** (see the [README](README.md)). Window O is the office: the normal window, signed in as `root` (password `Demo1234!`) at http://localhost:3180/login?client-code=demo.

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| The driver | code `EMP-0005`, password `Demo5678!`, `Võ Thanh Tùng` |
| Request A | the delivery of order A: to be delivered with a photo |
| Request B | the delivery of order B: to be reported not delivered |
| Request C | the delivery of order C: cancelled by the office in script 04 |
| The photo | any picture on the computer (the camera step is on ridge) |

**The camera.** A phone's camera needs a secure address, so the camera itself is tried on ridge with a real phone (steps 11 and 12). On this copy, in device mode, the page opens the app's own camera full screen: if your computer offers a camera it may show; if it does not, the page says so and offers "Dùng máy ảnh của điện thoại" (Use the phone's own camera), which chooses a file. Either way the steps after the photo are the same.

## Sign in and read the day

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | In window D, open http://localhost:3180/login?client-code=demo. Type `EMP-0005` in "Tên đăng nhập" (Username) and `Demo5678!` in "Mật khẩu" (Password), press "Đăng nhập" | The home page "Trang chủ". The bottom bar holds the driver's pages: the home page and "Của tôi" (My deliveries), and "Khác" (More) | Phone | [ ] | Note: |
| 2 | Press "Của tôi" (the page "Đơn giao của tôi", My deliveries) | A page with three tabs: "Đang chờ giao" (Pending delivery), "Đã giao" (Delivered) and "Đã hủy" (Cancelled), each with its count. The first tab that holds something is open. Requests A and B wait there, grouped by "Hôm nay" (Today); C is not there | Phone | [ ] | Note: |
| 3 | Read the card of request A | The number `GH-…`, the state "Đang chờ giao", the customer's name and address, and "Tiền cần thu: …" (Amount to collect) equal to order A's total | Phone | [ ] | Note: |
| 4 | Press the tab "Đã hủy" | Request C, "Đã hủy" (Cancelled), with "Lý do: Khách đổi ý" (Reason: the customer changed their mind) | Phone | [ ] | Note: |
| 5 | Press the tab "Đã giao" | Nothing from today yet: "Không có phiếu nào" (There are no notes) | Phone | [ ] | Note: |
| 6 | Open the filter ("Lọc đơn giao", Filter the deliveries) from the tab "Đang chờ giao" | A window to narrow the deliveries, with "Xem 2 đơn" (Show 2 deliveries). Close it without a change | Phone | [ ] | Note: |

## Deliver one, with a photo

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 7 | Go back to the tab "Đang chờ giao" and open request A | The page "Phiếu giao hàng GH-…": the customer, the address, the goods with the quantity, the amount to collect, and the note `Gọi trước khi giao` if you wrote it in script 04 | Phone | [ ] | Note: |
| 8 | Press the customer's phone number "Gọi …" (Call …) | The phone's dialler opens with the number. A computer cannot ring: the dialler opens only on a real phone | Ridge only | [ ] | Note: |
| 9 | Where the customer has no phone or address, press "Thêm số điện thoại, địa chỉ" (Add phone and address) | A window "Liên hệ của …" (… 's contact) with the boxes; after the save the customer keeps the phone or address for later orders. If the customer already has both, the act is not offered | Phone | [ ] | Note: |
| 10 | Look at the page before any photo is taken | The act "Báo đã giao" is not offered yet: a delivery needs its photo. The page offers "Chụp ảnh giao hàng" (Take a delivery photo) | Phone | [ ] | Note: |
| 11 | Press "Chụp ảnh giao hàng" | A phone's camera opens full screen ("Máy ảnh", Camera) with "Đưa hàng đã giao vào khung hình" (Put the delivered goods in the frame) and a shutter "Chụp ảnh" (Take a photo). On this copy it may say "Hãy cho phép dùng máy ảnh" or "Không tìm thấy máy ảnh" and offer "Dùng máy ảnh của điện thoại" | Phone, camera on ridge | [ ] | Note: |
| 12 | Take the photo with the shutter on ridge; on this copy press "Dùng máy ảnh của điện thoại" and choose any picture | After the shutter the picture is held up with "Chụp lại" (Retake) and "Dùng ảnh" (Use the photo); press "Dùng ảnh". A file chosen is kept at once. The picture shows with "Chụp thêm" (Take another), and "Báo đã giao" is offered. The browser may ask for the place: allow or refuse, both work | Phone | [ ] | Note: |
| 13 | Press the cross on the picture ("Xóa ảnh") and take or choose another | The picture is removed and the new one stands in its place | Phone | [ ] | Note: |
| 14 | Press "Báo đã giao" | The request is "Đã giao" and says "Giao lúc …" (Delivered at …) beside its state, with the picture and a line under it, "Võ Thanh Tùng chụp lúc …" (taken by … at …) or, for a file, "Võ Thanh Tùng gửi từ tệp lúc …" (sent from a file by … at …) | Phone | [ ] | Note: |
| 15 | Go back to "Đơn giao của tôi" and press "Đã giao" | Request A is in the tab "Đã giao" and no longer in "Đang chờ giao" | Phone | [ ] | Note: |
| 16 | Open request A again | It cannot be delivered again or cancelled: it holds its photo and no act to deliver | Phone | [ ] | Note: |

## A delivery that could not be made

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 17 | Open request B. Look under the delivery act | A press "Không giao được" (Could not deliver) | Phone | [ ] | Note: |
| 18 | Press it and read its choices | Three reasons: "Khách vắng" (The customer was not there), "Khách không nhận" (The customer refused it) and "Sai địa chỉ" (Wrong address), and the act "Xác nhận không giao" (Confirm not delivered) at the foot | Phone | [ ] | Note: |
| 19 | Choose "Khách vắng" and press "Xác nhận không giao" | Request B is cancelled with the reason. In "Đơn giao của tôi" it is in the tab "Đã hủy" with "Lý do: Khách vắng" | Phone | [ ] | Note: |

## The same at a computer's width

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 20 | In window O, give a new order E to `Võ Thanh Tùng` for today (script 04, steps 2 to 7 and 14 to 16). Then in a second private window at 1280 wide (with device mode off) sign in as `EMP-0005` and open "Đơn giao của tôi" | The side menu holds "Đơn giao của tôi". A press on the card of E opens a quick view with the customer, the goods and the amount to collect. A computer only reads: a delivery is made from a phone or a tablet | Computer | [ ] | Note: |
| 21 | Keep the address of E's delivery page from the phone window (window D) and open it in this window at 1280 wide | The page says "Đường dẫn này chỉ dùng trên điện thoại." (This address is for a phone only) with "Về danh sách" (Back to the list). No photo is taken from a computer | Computer | [ ] | Note: |

## The office reads it

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 22 | In window O, open order A | The state "Đã giao" (Delivered, green) and your picture, behind the tab "Ảnh" (Photo) on a computer and in the fold "Phiếu giao hàng" on a phone, not "Chưa nhận được ảnh chụp giao hàng." (The photo did not arrive) | Both | [ ] | Note: |
| 23 | Open order B | The state "Mới" (New) still, "Phiếu giao GH-… đã bị hủy: Khách vắng." (The request … was cancelled: …), "Bạn có thể chọn lại tài xế và ngày giao mới." (You can choose a driver and a day again) and the act "Giao lại đơn này" (Re-dispatch delivery) | Both | [ ] | Note: |
| 24 | Open the page "Phiếu giao hàng" (Delivery notes) for today | Requests A (Đã giao) and B (Đã hủy) of `Võ Thanh Tùng` are listed under the driver | Both | [ ] | Note: |

**What it leaves:** request A delivered with its photo (and request E too, if you did steps 20 and 21), order B still "Mới" and free to be given again, request C cancelled. Script 06 closes the driver's day with this.
