# Test scripts: walk through credo on your own computer

This page is for the people who test credo by hand: the product owner today, sales partners and testers later. After it you can start your own copy of credo, sign in, follow a script step by step, and report what you saw so that someone can fix it. You need no code and no terminal beyond two commands.

**For now:** these scripts are written for the old local copy's made-up company, "Minh Phát", which the local copy no longer holds.
Until `main` holds the new copy, run `pnpm local` from the `pre-merge` folder only, not from the `wip-sales-ready` folder named below.
`pnpm local down` deletes every shop on your copy.

A script is a page of numbered steps. Each step says what to do, what should show, at which width, and has a box to tick and a line for your note. The scripts follow the life of a new company, in order: it signs up, sets itself up, adds its people, its customers and products, takes orders, delivers them with a driver's phone, closes the day, and makes the app its own.

## When to run them

- **Before a meeting,** to rehearse a demo. Run the script of the part you will show (the list below says how long each takes).
- **After a change,** to see that nothing broke. Run the whole round, in order.
- **Before a new company is let in,** the whole round, once, on a clean copy.

The scripts use invented data only. Nothing in them touches a real company.

## Start your copy

The copy is the whole app on this computer. It runs the code of the folder you start it in, so start it in the folder of the code you want to test. Only one copy runs per machine: take down the one running now first.

Step 1. Stop the copy that runs now (its data is kept):

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/wip-sales-ready" && pnpm local stop
```

You will see each part end, one line each, and a last line saying the copy is stopped and its data kept. If nothing was running it says so in one line.

Step 2. For a clean round, take it all away, data included (skip this if you want to keep what the last round made):

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/wip-sales-ready" && pnpm local down
```

You will see a last line, "down: everything is cleared".

Step 3. Bring up the copy and keep watching the screens:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/wip-sales-ready" && pnpm local up --watch
```

It prints a line saying it is building and until what time, then "still working" every 30 seconds. At the end it prints the address to open, the demo company's sign-in link and its password. Leave this terminal open: it rebuilds the screens at each saved change, and a reload of the page shows it. **It prints a password, so never paste its output into a file or a message.**

To test another folder's code, put that worktree's folder name in place of `wip-sales-ready` in the three commands. Each command finds the project's folder by itself, so you can paste it from any folder inside one of your copy's worktrees (not from the folder that holds `.bare`).

## Sign in

The address is http://localhost:3180. The copy holds an invented company, "Minh Phát" (the demo company), already filled in: people, customers, products some old orders from early November, and orders of the two weeks before today and the week after.

| What | Value |
| --- | --- |
| The demo company's sign-in page | http://localhost:3180/login?client-code=demo |
| Name ("Tên đăng nhập", Username) | `root` |
| Password ("Mật khẩu", Password) | `Demo1234!` (the same on every start, local copy only) |
| Credo's own console (the operator) | http://localhost:3180/operator, press "Đăng nhập bằng khóa truy cập" (Sign in with a passkey); this copy answers for the passkey and asks nothing of your device |
| The page where a new company signs up | http://localhost:3180/sign-up |

`root` is the company's owner ("Quản trị"). The owner may do everything in the company. Other people of the demo company have first passwords that nobody sees; script 02 shows how the owner gives a person a password, a QR code or sign-in details, so that you can sign in as that person.

Some scripts need two people at once (the owner and a driver, or a company and credo's console). Use a **private window** of your browser for the second person, so that the two do not sign each other out.

## The two widths

Each step says "Both", "Computer" or "Phone".

- **Computer:** the browser window about 1280 pixels wide.
- **Phone:** the browser's device mode at 390 pixels wide. In Chrome, open the developer tools and press the device toolbar button, then choose a phone or set the width to 390. Keep device mode on for the whole phone script, and reload the page after you switch it on.

A step marked "Both" is done once at each width the first time you run it, and once at the width you choose after that. A step marked "Ridge only" cannot be shown on this copy and is tried on ridge, the shared test copy.

**The camera and anything else that leaves the computer.** The phone's camera needs a secure address, and a copy on your computer is not a phone. The delivery photo's camera, an email, a text message sent from the phone's share sheet and a real phone call are therefore tried on ridge, with a real phone. On this copy the same steps are tried as far as they go: where a camera is missing the page offers the phone's own camera or a file ("Dùng máy ảnh của điện thoại", Use the phone's own camera), and a computer-width step chooses a picture from a file.

## How to report a fault

For every step that did not show what it should, write a note in the script's "Note:" column and send one report with:

1. **The script and the step number,** for example "script 04, step 12".
2. **The width:** computer (1280) or phone (390).
3. **What you saw, against what should have shown.** Use the words on the screen, in quotation marks.
4. **A picture,** if you took one: its path on your computer.
5. **The language** the app was in, if you changed it.

Tick the box only when the step showed exactly what it says. Leave it empty on a fault and write the note.

## The scripts

| # | Script | About | Needs before |
| --- | --- | --- | --- |
| 01 | [A new company signs up and sets itself up](01-sign-up-and-first-setup.md) | 14 minutes | The copy running |
| 02 | [The staff](02-staff.md) | 15 minutes | The copy running |
| 03 | [Customers, products and the stock](03-customers-products-stock.md) | 15 minutes | The copy running |
| 04 | [Orders](04-orders.md) | 15 minutes | Script 02 (the driver's password) |
| 05 | [The driver's day, on a phone](05-driver-day-phone.md) | 12 minutes | Script 04 |
| 06 | [The office closes a driver's day](06-close-the-day.md) | 10 minutes | Script 05 |
| 07 | [A company's own steps, colours and button names](07-own-steps.md) | 12 minutes | The copy running |
| 08 | [Settings and your own account](08-settings-and-account.md) | 10 minutes | The copy running |

The whole round takes about 1 hour 45 minutes. Run 04, 05 and 06 on the same day, because they work on today's deliveries.

## What the scripts do not cover

- Importing staff from Excel (it works as the customers' import in script 03).
- Credo's console pages "Mức dùng & chi phí" (Usage & costs) and "Nhật ký hoạt động" (Activity log): both say "Sắp ra mắt" (Coming soon) and nothing else.
- Moving a company to another server and deleting a company, in credo's console.
- Passkeys on a real device.

## Where the scripts come from

The steps follow what the app does, read from its own screens and words. If a screen says something else than a script, the screen is right: write it in the note, so that the script is mended.
