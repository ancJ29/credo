# For the product owner: what credo does today

This page is for you if you decide what credo does. After about ten minutes you know what a company can do in credo today, what it cannot, and what to ask us. It is read against the program, so where an older page differs, this one is right.

## 1. Credo in one minute

Credo is a small order-and-delivery program for very small companies, about ten people, in Vietnam. The office takes an order, prices it from the company's product list and gives it to a person to deliver on a day. That person delivers and takes a photo. At day's end the office counts the cash handed in and closes the day.

It runs on a phone, a tablet or a computer, in Vietnamese and English, in a recent Chrome or Safari (an iPhone needs iOS 16.4 or newer; an older device is told so).

**Where it stands.** No real company works in it yet. The shared test copy, [ridge](words.md#ridge), holds invented companies. Built but not yet on that copy: a company's own steps and rules, the stock, the page that edits them, the choice of list columns, and the newest wording.

## 2. Who uses it

| Who | Comes to | On | May not |
| --- | --- | --- | --- |
| The company's owner | Everything in the company, and what only she may do: passwords, QR codes, invitations, departments, rights, Excel imports, own steps and fields, deleting a person | Phone or computer; Excel imports on a computer | Change what only credo's people change (part 5) |
| The office: anyone the owner gives rights | Orders, customers, products and deliveries as their rights go: write a draft, give an order to a driver, change a day, cancel, count stock, close a driver's day | Computer, tablet or phone | Anything their rights leave out, and never the owner's own acts |
| Whoever delivers | "Đơn giao của tôi" (my deliveries): their own requests, a call button, photo, "Báo đã giao" (delivered) | Phone | Deliver another's request, deliver without the photo, or on a closed day |
| Credo's own people (operators) | The console: approve, refuse or add companies, give an owner a new password, move or delete a company, set what only credo sets | Computer or phone | The console has no page for a company's orders or deliveries |

## 3. How a company begins

1. **It asks.** A company opens the sign-up page and gives its name, the owner's full name, a phone number and a password.
2. **Credo approves.** A credo person calls to confirm, then approves or refuses. An operator can also add a company and hand over its sign-in link and a first password, shown once.
3. **The owner's first minute.** The owner is the company's first person, code USR-0001. She is asked once to set up: departments (suggested "Văn phòng", "Kho", "Giao nhận"), how many people each has, and how a staff code looks. Credo then makes the people, named only by their code ("Chưa đặt tên"). She may press "Để sau" (later) and set up from the staff list.
4. **The people invited.** She names each person and sends an invitation: a link, shared from her own phone, that signs that person in once within 3 days. Credo sends no email or text.

A new company starts in Vietnamese only, with sign-in by code and password and by QR or invitation, and with every person holding every right until the owner narrows them. Customers, products and staff can also be loaded from an Excel or CSV file.

**The first minute is being changed this week:** a second way will lead straight to the first order, with staff added on the way. It is written here once it lands.

## 4. The life of an order

| Step | Who | What credo does by itself | Can it go back? |
| --- | --- | --- | --- |
| 1. Write it | The office types the customer and lines; a new customer or product can be added right in the order. "Lưu nháp" saves a draft | Numbers it DH-00001, takes each product's price as it is now, works out each line and the total | Yes. A draft can be changed and saved again, or cancelled |
| 2. Give it | The office presses "Giao đơn này" and chooses a driver (the owner always qualifies) and a day | Makes the delivery request GH-00001 for that driver and day; the order becomes "Đã xác nhận". Where the company keeps stock, goods are set aside | The lines can no longer change. The day can move. The request can be cancelled, freeing the order to be given again. Cancelling the order cancels its waiting request |
| 3. Deliver | The driver calls the customer, takes the photo, presses "Báo đã giao" | Saves the request as delivered and the order as "Đã giao hàng" together. Where stock is kept, goods leave the warehouse | No. A delivered order and its request cannot be cancelled or reopened |
| 4. Close the day | The office types the cash handed in and presses "Chốt sổ ngày" | Cancels that driver's requests still waiting that day, frees their orders, and writes the closed day with who closed it | No |

Each step is saved whole: the order, its request and the stock change together or not at all, and the order's history records it. An order has one live delivery request at a time.

## 5. What a company may make its own

| It may make its own | How |
| --- | --- |
| Its steps and rules | Under "Trạng thái và quy tắc" the owner adds named steps (in both languages) before an order or delivery is finished, says which may move to which, and writes rules such as "when the delivery reaches this step, the order moves to that one". Credo refuses a set that would stop orders. By default two rules run: delivered makes the order delivered; a cancelled request puts it back to confirmed |
| Where its goods are | At each step of an order: not set aside, "Giữ hàng" (set aside) or "Xuất kho" (out of the warehouse). A new company moves no stock until it turns this on |
| Its own fields | On staff, customers and products: text, number, date or choice. Not on orders |
| Its rights | 22 rights over staff, settings, customers, products, orders and deliveries. They stack: company-wide, then department, then position, then person; the later wins. The owner holds all |
| Its codes | The format of staff codes |
| Its languages and look | Vietnamese, English or both; name, colour, logo, look of header and menu |

**Credo's people alone** change: which groups of Settings a company sees, its ways to sign in (code and password, email, QR, passkey), which personal items staff hold (picture, second phone, short name, ID card, licence, birth date, start date, address), and which machine a company lives on. They can also edit its steps, fields and rights for it.

## 6. The stock

Each product holds two figures. **"Trong kho"** is what stands in the warehouse, goods set aside included. **"Đang giữ cho đơn"** is the part set aside for orders.

- **What moves them.** The company's steps, if it turned goods on: setting aside raises the second figure; taking out lowers the first and releases the set-aside part; a cancel gives the goods back. A count moves the first. Nothing else does.
- **A count.** Whoever may edit products types what is on the shelf, loaded goods included. Credo sets the first figure to it. If the figure moved meanwhile, the count is refused and shows the new one. The product's page lists 30 days of changes, who and when.
- **Below zero.** A figure below zero is shown in red, as it is. It means more went out than was counted: count again. Credo never stops an order over a shortage.
- **Not built:** goods received, returns, several warehouses, lots, money value.

## 7. The money

- **Where a price comes from.** The product list's price, in whole đồng, when the draft is saved; a later change does not touch an order already given. A line is quantity times price, rounded to whole đồng; the total is the sum. There is no discount, tax, fee or part payment.
- **What the driver collects.** The order's total, in cash. Credo records no payment per customer.
- **The day's close.** For one driver and day, credo adds up what the delivered requests were to collect. The office types the cash handed in; the difference shows as short, exact or over.
- **Why it is final.** A closed day cannot change, so its figure stands for the cash, and nothing more goes to that driver that day.

## 8. Rules worth knowing by heart

| The rule | What it means for a person |
| --- | --- |
| Only a draft is edited | After "Giao đơn này", a wrong quantity means cancelling and writing a new order |
| A delivery day is never before the order's day, at most 60 days after the day it is given, and at most 29 days before it | A day outside that is refused |
| A deleted customer or product leaves old orders as written | A draft that names it cannot be saved or given, and says which is gone. Deleting needs a right of its own, which only the owner holds until she ticks it for others |
| A staff, customer or product code may change; an order or delivery number never | Whoever may edit the record can fix a code at any time |
| A history is kept 180 days | An order's and a person's history reach back that far |
| A person is locked, not removed | A locked person cannot sign in. Only the owner deletes a person; the owner cannot be locked |
| Two people save one order | The second is told it changed and is not saved |
| A password has 8 characters or more, a capital, a small letter, a digit and one of @ $ ! % * ? & | After five wrong tries a name waits 30 seconds, doubling up to 15 minutes |
| A delivery needs its photo | Without it the request stays waiting |

## 9. What credo does not do yet

**Decided, and waits its turn**

- A list of every order not yet delivered waits for the order and delivery screens' round.
- Marking a delivery delivered before its day is allowed for now, to be settled.
- Before the first real company: alarms for inside failures, copies kept past 7 days, a restore tried once.

**Put aside by the owner's word:** showing where a driver is on a map; a trial order kept apart from real ones; design for weak phones; another kind of store, until a company outgrows the present one.

**Named, not decided:** correcting a confirmed order, a price or discount by hand, a report of totals, a customer's debt, a search past the weeks the orders page has read, a forgotten password reset without the owner, a list sent out to Excel. The console's "Usage & costs" and "Activity log" and the Settings for orders and deliveries are empty "coming soon" pages. An address corrected after an order is given does not reach its waiting delivery.

## 10. Its limits

- An order holds up to 50 lines. A quantity runs from 0.001 to 100,000, to three decimals. A price is whole đồng, up to a trillion.
- The first setup makes up to 100 people; an Excel import takes up to 500 rows, 2 MB.
- Steps: up to 20 for orders and 20 for deliveries, 20 rules, a name up to 40 characters. Own fields: up to 30 a list.
- An invitation lasts 3 days and a QR code 15 minutes.
- It is sized for under 1,000 customers, 1,000 products and 1,000 saves an hour in one company: design sizes, not stops.

## 11. How to see it, and how to ask for a change

- [What credo has today](what-credo-has.md) says how to check a piece yourself on [ridge](words.md#ridge) with a [demo copy](words.md#demo-copy), an invented company.
- [Can we take a real client yet?](ready-for-a-client.md) gives today's answer and its gaps.
- What comes next is in [Next, in order](../products.md#next-in-order).
- **To ask for a change,** tell us what the person at the screen cannot do and why it matters. Question and answer are written on the [questions and answers](questions.md) page.

Last read against the system on 2026-12-17 10:37. It is read again as each campaign closes and every Friday.
