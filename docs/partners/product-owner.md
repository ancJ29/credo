# For the product owner: what credo does today

This page is for you if you decide what credo does. After about ten minutes you know what a company can do in credo today, what it cannot, and what to ask us. It is read against the program; where an older page differs, this one is right.

## 1. Credo in one minute

Credo is a small order-and-delivery program for very small companies, about ten people, in Vietnam. The office takes an order, prices it from the company's product list and gives it to a person to deliver on a day. That person delivers and takes a photo. At day's end the office counts the cash handed in and closes the day.

It runs on a phone, a tablet or a computer, in Vietnamese and English, in a recent Chrome or Safari (an iPhone needs iOS 16.4 or newer; older devices are told so).

**Where it stands.** No real company works in it yet. The shared test copy, [fjord](words.md#fjord), holds invented companies. The first shared copy, ridge, ran everything described on this page as of 25 December 2026; it was taken down on 30 December.

## 2. Who uses it

| Who | Comes to | On | May not |
| --- | --- | --- | --- |
| The company's owner | Everything in the company, and what only she may do: passwords, QR codes, sign-in details to send, departments, rights, the first setup or first order, Excel imports, own steps and fields, deleting a person | Phone or computer; Excel imports on a computer | Change what only credo's people change (part 5) |
| The office: anyone the owner gives rights | Orders, customers, products and deliveries as their rights go: write a draft, give an order to a driver, change a day, cancel, record a payment, count stock, close a driver's day | Computer, tablet or phone | Anything their rights leave out, and never the owner's own acts |
| Whoever delivers | Their own home, with the next delivery first; "Đơn giao của tôi" (my deliveries): their own requests, a call button, photo, "Báo đã giao" (delivered) | Phone | Deliver another's request, deliver without the photo, or on a closed day |
| Credo's own people (operators) | The console: approve, refuse or add companies, give an owner a new password, move or delete a company, set what only credo sets | Computer or phone | The console has no page for a company's orders or deliveries |

## 3. How a company begins

1. **It asks.** A company presses "Đăng ký dùng thử" (try it) on credo's front page and gives its name, the owner's full name and her phone number. It sets no password.
2. **Credo approves.** A credo person calls to confirm, then approves or refuses. Approving makes a first password; credo shows the sign-in link, the phone and that password once, to send to the owner. An operator who adds a company by hand gets the same. The phone that signed up enters only with that password.
3. **The owner's first minute.** The owner is the company's first person, code NV-001, shown as "Quản trị" (the one who runs the company's account). Every sign-in, hers included, opens on the home page, "Trang chủ" (part 3a). Once credo has opened the staff settings for the company (part 5), her first screen, shown while she is alone and the company has no department, offers two ways.
   - **The setup.** Departments (suggested "Văn phòng", "Kho", "Giao nhận"), people in each, the staff code's look. She is not listed among them. Credo makes the people, named only by code ("Chưa nhập tên"). She presses the main button once.
   - **"Bỏ qua và tạo đơn hàng"** (make an order at once) opens a new order, a real one, and the app does not open on the setup again. She writes it as in part 4. While she alone may deliver, her name already stands in the box; she presses "Tạo phiếu giao" and may deliver it herself ("Mở để giao hàng", then the photo).
   - **Adding a person while giving an order.** Only the owner sees "Thêm nhân viên" in the list of who delivers; a name is enough. Credo shows the message to send (step 4's sign-in details), and "Về đơn hàng" brings her back to the same order with that person chosen. If the person may not deliver, she is added anyway and the page says so.
   - **Back to the setup.** After she adds people, a grey line on the staff list, "Chưa có phòng ban.", leads back to it until a department exists or she closes it with its cross ("Không hiện lại"). There the second button reads "Để sau" (later) and leads to the staff list. People already there stay as they are; the numbers she types are further people.
4. **The people signed in.** She names each person ("Nhập tên") and sends the sign-in details ("thông tin đăng nhập"): a link, shared from her phone, that signs that person in once within 3 days. Credo sends no email or text.

**3a. The home page.** There are two. A person who delivers sees the driver's: the next delivery first, with a call button, then the rest of the day and, where prices are kept, the cash to collect. The owner, and anyone who does not deliver, sees the office's: the orders as the orders list's own filters sort them, today's deliveries a driver a row, the days not yet closed (with "Đối soát" on), and "Tạo đơn hàng" (make an order). Each block shows only what the person's rights open. Both are first versions. Everyone also has "Hồ sơ của tôi" (my profile): own details and password, and their last ten acts.

A new company starts in Vietnamese only, with sign-in by code and password and by QR or sign-in link, and with every person holding every right but recording payments and seeing colleagues' personal information until the owner narrows them (the owner alone records and cancels payments until she ticks "Ghi nhận thanh toán" for a layer or a person, and alone is sent the ID card, licence, dates and address until she ticks the right to see them), and with stock and "Đối soát" (the day's close) off. Customers, products and staff can also be loaded from Excel or CSV.

## 4. The life of an order

| Step | Who | What credo does by itself | Can it go back? |
| --- | --- | --- | --- |
| 1. Write it | The office types the customer and lines; a new customer or product can be added right in the order. "Lưu nháp" saves a draft. Under credo's own steps, "Chốt đơn" (place order) then makes it "Mới" (new), and "Lưu" on a new order does both at once | Numbers it by its day, DH-261218-001 (the next that day is 002; each day starts again at 001), takes each product's price as it is now, where it has one, and works out each line; the total only when every line has a price | Yes. A draft can be changed and saved again, or cancelled |
| 2. Give it | The office presses "Tạo phiếu giao" (or the company's name for it) and chooses a driver (the owner qualifies unless departments were named to deliver, part 5; she may add a person here, part 3), a day, and all or part of each line | Makes the delivery request GH-261218-001 (numbered the same way, by the day it is made) for that driver and day; the order is then "Mới" under credo's own steps (or at the step the company named). Where the company keeps stock, goods are set aside | "Sửa đơn" changes lines and note only before goods are set aside and before the driver starts. Until something is delivered or the goods leave, "Chuyển về nháp" takes the order back to draft. The day can move. The request can be cancelled, freeing the order to be given again. Cancelling the order cancels its waiting request |
| 3. Deliver | The driver calls the customer, takes the photo, presses "Báo đã giao" (or the company's name for it). On a phone the app's own camera opens full screen and the photo is taken live, never picked from old ones; on a tablet or a computer it is chosen from a file. Before that, the note says what is left to collect: the total less payments already recorded, "Không thu tiền" where nothing is left | Saves the request as delivered and the order as "Đã giao hàng" together. Files the photo under the company's code and the day, with who took it and when, and keeps where it was taken (on a phone); "Xem bản đồ" under the photo opens that point on the map, for whoever may see the photo. A line under the photo says "Taken by … at …" or, from a file, "Sent from a file by … at …". Where stock is kept, goods leave the warehouse | No. A delivered order and its request cannot be cancelled or reopened; goods brought back are recorded as "Khách trả hàng" (a return) |
| 4. Close the day, with "Đối soát" on | The office types the cash handed in and presses "Chốt sổ ngày" | Cancels that driver's requests still waiting that day, frees their orders, and writes the closed day with who closed it. Where the day's notes have no prices, one press closes it and no cash is typed | No |

Each step is saved whole: order, request and stock change together or not at all, and the history records it. An order has one live request at a time. A confirmed order with none may instead go "Giao ngoài" (collected at the counter, or sent by a carrier), and an open order may be marked "Gấp" (urgent). Where the company turns it on, the office may report a delivery for the driver, with no photo ("Văn phòng được báo đã giao thay tài xế").

## 5. What a company may make its own

| It may make its own | How |
| --- | --- |
| Its steps | Under "Quy trình đơn hàng" the owner reads one line, the order's steps and then the delivery's. She adds, renames, moves and removes steps of the shop's own (in both languages, at most 15) before the delivery, gives each step one of thirteen colours, names who may press it, and chooses whether the goods' leaving the shop is recorded. A step given to named people cannot be passed over by others |
| Its step's colour and button | The colour shows on that step's badge wherever an order or a delivery shows. Each step may also name the button that brings a record to it ("Bắt đầu giao" for "Đang giao"); where none is named, the button reads "Chuyển sang" and the step's name. Credo's own buttons ("Tạo phiếu giao", "Báo đã giao", "Hủy đơn hàng") take the name the company gives them. A button takes its step's colour; a cancel stays plain to see as one, its question and last press red. The same button name on two steps of one kind is refused |
| Where its goods are | Under "Tồn kho" the owner turns on holding and deducting by order, then chooses when goods are held (at the confirm, from a step, or never) and when they leave the stock (as they leave the shop, or as the customer has them). A new company moves no stock until it turns this on |
| Its own fields | On staff, customers and products: text, number, date or choice; on customers and products also several choices or a typed list. Not on orders |
| Its rights | 24 rights over staff, settings, customers, products, orders, deliveries, prices and payments; without the price right a person is sent no price (whoever collects the cash still gets the sum to collect). They stack: company-wide, then department, then position, then person; the later wins. The owner holds all |
| Who delivers, stock and the day's close | In the delivery settings the owner ticks which departments may be named as driver. "Quản lý tồn kho" and "Đối soát và chốt sổ ngày" are switches |
| Its codes | The format of staff codes, and the start of an order's and of a delivery request's code (each has its own page in Settings); the day and the day's number always follow it |
| Whether it keeps prices | The owner's choice, "Quản lý giá bán" (manage selling prices), asked once at the first new order, product or products import where credo has opened that setting (until then prices are required), and changed in Settings. On: every product has a price. Off: a price is optional everywhere and the company may use credo for operations alone (part 7) |
| Its languages and look | Vietnamese, English or both; name, colour, logo, look of header and menu |

**Credo's people alone** change: which sections of Settings a company may set (a new one starts with "Thương hiệu", its brand, alone, and credo opens the rest), its ways to sign in (code and password, email, QR, passkey), which personal items staff hold (picture, second phone, short name, ID card, licence, birth date, start date, address), and which machine a company lives on. They can also edit its steps, fields and rights for it.

## 6. The stock

Each product holds two figures. **"Trong kho"** is what stands in the warehouse, goods set aside included. **"Đang giữ cho đơn"** is the part set aside for orders.

- **What moves them.** With stock on, the company's steps: setting aside raises the second figure; taking out lowers the first and releases the set-aside part; a cancel frees what was set aside, and goods already out come back with "Đã nhận lại hàng". A count, "Nhập hàng" (goods received) and a return of good items move the first too.
- **A count.** Whoever may edit products types what is on the shelf, loaded goods too. Credo sets the first figure to it. If the figure moved meanwhile, the count is refused and shows the new one. The product page lists 30 days of changes, each with who made it and, where it came from an order, that order's number (a link for whoever may open orders).
- **Below zero.** A figure below zero is shown in red, as it is. It means more went out than was counted: count again. Credo never stops an order for a shortage.
- **Not built:** several warehouses, lots, money value.

## 7. The money

- **Prices are optional.** A company that answers "Không" to "Quản lý giá bán" runs credo as an operations tool: products, orders and deliveries work in quantities, and money shows only where someone typed a price. Answering "Có" makes every product need a price. Turning it off erases nothing; turning it on again asks a price of each product without one at its next save.
- **Where a price comes from.** The product list's price, in whole đồng, when the draft is saved; a later change does not touch an order already given. A line is quantity times price, rounded to whole đồng. An order has a total, the sum, only when every line has a price; without a total it has no money to collect and no payment. There is no discount, tax or fee.
- **What the driver collects.** What is left of what they carry, in cash, where it has a total: payments already recorded against the order come off it, the oldest delivery first ("Không thu tiền" where nothing is left). A payment recorded or cancelled changes the figure on the driver's note until the day is closed.
- **Payments.** An order shows "Chưa thu tiền", "Đã thu 1 phần" or "Đã thu tiền" (unpaid, part paid, paid). Whoever holds the payments right records cash or a transfer, in full or in part (in a new company the owner alone, until she ticks "Ghi nhận thanh toán"); a day's close records the delivered notes' cash by itself.
- **The day's close.** For one driver and day, credo adds up what the delivered requests had left to collect, and records that as paid (a note with nothing left records none). The office types the cash handed in; the difference shows as short, exact or over. A day with no priced note has no cash to count; a day with some counts those alone.
- **Why it is final.** A closed day cannot change, so its figure stands for the cash; nothing more goes to that driver that day.
- **With "Đối soát" off** (a new company starts so) there is no close: payments are recorded by hand, order by order.

## 8. Rules worth knowing by heart

| The rule | What it means for a person |
| --- | --- |
| A given order is corrected only early | Once goods are set aside or the driver has started, "Sửa đơn" is gone: take the order back to draft, or cancel it |
| A delivery day has an earliest and a latest day | The earliest is the order's own day, or 29 days before today if that is later, so a past day can be picked for an order written days ago. The latest is 60 days after today |
| A deleted customer or product leaves old orders as written | A draft that names it cannot be saved or given, and says which is gone. Deleting needs a right of its own, which the owner can take away like the others |
| A staff, customer or product code may change; an order or delivery number never | Whoever may edit the record can fix a code at any time. Orders and requests made before the new shape keep their old codes (DH-00042) |
| The deliveries list reads one day or a range | A range may cover up to 31 days; it shows a group for each day, each request with its driver. Closing a driver's day stays on one day |
| On a phone, a record has a dock | An order's or person's page has no top or bottom bar there; at its foot a dock holds back, the kind's list and home. The bottom bar elsewhere holds home, three more pages and "Khác" (a person who has more than three pages beside home finds the rest, customers among them, in "Khác") |
| A history is kept 180 days | An order's and a person's history reach back that far |
| When somebody leaves, lock them | A locked person cannot sign in and their history stays. The owner may also delete a person; the owner cannot be locked |
| Two people save one order | The second is told it changed and is not saved |
| A password has 8 characters or more, a capital, a small letter, a digit and one of @ $ ! % * ? & | After five wrong tries a name waits 30 seconds, doubling up to 15 minutes |
| A driver's delivery needs its photo | Without it the request stays waiting |

## 9. What credo does not do yet

**Decided, and waits its turn**

- A list of every order not yet delivered waits for the order and delivery screens' round.
- Marking a delivery delivered before its day is allowed for now, to be settled.
- Before the first real company: production itself, not set up yet. Copies kept 30 days and putting one company back are built; a health check that tells somebody is not, and comes later.

**Put aside by the owner's word:** showing where a driver is on a map; a trial order kept apart from real ones (the first order is a real one, kept like any other); design for weak phones.

**Named, not decided:**

- A price or discount by hand.
- A report of totals, a customer's debt.
- A search past the weeks the orders page has read, for anything but an order's code: a code typed in full finds its order on any day, a name or a phone only among the weeks read.
- A forgotten password reset without the owner, a list sent out to Excel.
- The console's "Usage & costs" and "Activity log": empty "coming soon" pages.
- An address corrected after an order is given does not reach its waiting delivery.

## 10. Its limits

- An order holds up to 50 lines. A quantity runs from 0.001 to 100,000, to three decimals. A price is whole đồng, up to a trillion.
- The first setup makes up to 100 people; an Excel import takes up to 500 rows, 2 MB.
- Steps: up to 20 for orders and 20 for deliveries, 20 rules, a name up to 40 characters, thirteen colours to choose from. Own fields: up to 30 a list.
- A sign-in link lasts 3 days and a QR code 15 minutes.
- It is sized for under 1,000 customers, 1,000 products and 1,000 saves an hour in one company.

## 11. How to see it, and how to ask for a change

- [What credo has today](what-credo-has.md) says how to check a piece yourself on [fjord](words.md#fjord) with an invented company.
- [Can we take a real client yet?](ready-for-a-client.md) gives today's answer and its gaps.
- What comes next is in [Next, in order](../products.md#next-in-order).
- **To ask for a change,** tell us what the person at the screen cannot do and why it matters. Question and answer are written on the [questions and answers](questions.md) page.

Last read against the system on 2026-12-24 22:28. It is read again as each campaign closes and every Friday.
