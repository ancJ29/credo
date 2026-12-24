# Script 06: The office closes a driver's day

**About 10 minutes.** At the day's end the office counts the cash a driver handed in against what the delivered orders were to collect, sees the difference, and closes the day once. A closed day cannot change.

**Needs before:** script 05 (request A delivered, order B still "Mới"). Do it the same day as scripts 04 and 05: it closes today.

**One window.** The office: sign in at http://localhost:3180/login?client-code=demo as `root`, password `Demo1234!`. A second window for the driver is optional (step 17).

**The data it uses (all invented).**

| What | Value |
| --- | --- |
| The driver and the day | `Võ Thanh Tùng`, today |
| The cash to type | the exact figure first, a wrong figure before it |

**Words to know.** "Đối soát" (Reconcile) is the check of a driver's cash against the day's deliveries. "Chốt sổ ngày" (Close the day) ends it: the cash and the difference cannot be changed after it. The cash is what the driver collected from customers in hand; the close records each delivered note's cash as a payment on its order.

## Before the close

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 1 | Write and give a new order F to `Võ Thanh Tùng` for today (script 04, steps 2 to 7 and 14 to 16) | Request F is "Đang chờ giao" (Pending delivery): it will still be waiting when the day closes | Both | [ ] | Note: |
| 2 | Open "Phiếu giao hàng" (Delivery notes) and read today | A group for the driver `Võ Thanh Tùng` with his requests. The requests of the day are each with a number, a customer, a state and "Tiền cần thu". At the top a line says how many deliveries are done, "Đã giao 1 / 2 đơn" (Delivered 1 of 2 orders) or more, and "Chưa chốt sổ" (Reconciliation open) | Both | [ ] | Note: |
| 3 | Change the day to a range of two days that holds today (the list reads one day or a range) | The requests are listed in a group for each day, each with its driver. A range covers up to 31 days; closing a driver's day stays on one day | Computer | [ ] | Note: |

## Count the cash

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 4 | Press "Đối soát" (Reconcile) on the driver's group | The page "Đối soát thu tiền: Võ Thanh Tùng" (on a phone its title is "Đối soát" and a grey line says "Tiền cần thu: …"). A part "Đơn đã giao" (Delivered orders) holds request A; a part "Đang chờ giao" holds request F; "Tổng tiền thu hộ" (Total to collect) is order A's total | Both | [ ] | Note: |
| 5 | Press "Quay lại danh sách giao hàng" (Back to the deliveries list) and then "Đối soát" again | The list, then the page again, with the cash box empty | Both | [ ] | Note: |
| 6 | In "Tiền mặt tài xế nộp" (Cash the driver remitted) type a figure 100.000 lower than "Tổng tiền thu hộ" | The line "Thiếu: 100.000 đ" (Shortfall) | Both | [ ] | Note: |
| 7 | Type a figure 100.000 higher | The line "Thừa: 100.000 đ" (Surplus) | Both | [ ] | Note: |
| 8 | Type a figure with a letter or a minus sign, for example `-5` | The box says "Số tiền nguyên, từ 0 đ" (a whole sum from 0 đ) and nothing can be closed | Both | [ ] | Note: |
| 9 | Type exactly "Tổng tiền thu hộ" | The line "Khớp, không chênh lệch" (Exact, no difference) | Both | [ ] | Note: |

## Close the day

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 10 | Press "Chốt sổ ngày" (Close the day) | A part with "Sổ đã chốt là quyết toán cuối cùng: số tiền nộp và chênh lệch sẽ không thể chỉnh sửa." (A closed day is the final settlement) and a question "Xác nhận chốt sổ ngày cho Võ Thanh Tùng?" with "Tiền mặt đã nộp: …", "Chênh lệch: không" and "Còn 1 phiếu giao đang chờ. Chốt ngày sẽ hủy các phiếu này để điều phối lại." (1 request is still pending: closing cancels it so it can be given again) | Both | [ ] | Note: |
| 11 | Press "Giữ sổ mở" (Keep the day open) | The question goes away and the day is still open, with the cash typed | Both | [ ] | Note: |
| 12 | Press "Chốt sổ ngày" again and then "Chốt sổ" (Close) | "Đã chốt sổ ngày thành công." (The day was closed). The part "Đã chốt sổ" (Reconciled and closed) shows "Tiền thực thu" (Cash received), "Chênh lệch" (Discrepancy) and "Người chốt sổ" (Closed by) with `root (quản trị cấp cao)` | Both | [ ] | Note: |
| 13 | Look for the box of the cash and the act "Chốt sổ ngày" | Neither is there: a closed day has no second close and no change | Both | [ ] | Note: |
| 14 | Go back to "Phiếu giao hàng" | The driver's group reads "Đã chốt · …" (Closed) with the difference, instead of "Chưa chốt sổ" | Both | [ ] | Note: |

## What the close did

| # | What to do | What should show | Width | Done | Note: |
| --- | --- | --- | --- | --- | --- |
| 15 | Open order F | The order is still at its step ("Mới"), its request is cancelled, and the page says "Bạn có thể chọn lại tài xế và ngày giao mới." The order was freed by the close | Both | [ ] | Note: |
| 16 | Press "Giao lại đơn này" (Re-dispatch delivery), choose `Võ Thanh Tùng` and today, then "Giao lại" (Re-dispatch) | The day is refused: the page says the driver's day is closed ("Ngày này đã chốt sổ cho tài xế. Hãy chọn ngày khác." (This day is closed for the driver. Choose another day)) | Both | [ ] | Note: |
| 17 | Choose another driver or tomorrow and press "Giao lại" | "Đã gửi lại thành công. Đã tạo phiếu giao hàng …" (Sent again). Order F has a new request | Both | [ ] | Note: |
| 18 | Do the same for order B (the one not delivered in script 05) | Order B has a new request | Both | [ ] | Note: |
| 19 | In a second window signed in as `EMP-0005` look at "Đơn giao của tôi" | The requests of the closed day are no longer waiting. | Phone | [ ] | Note: |

**What it leaves:** today closed for `Võ Thanh Tùng`; orders B and F given again for another day. Keep them: the later scripts do not need them, and the next round starts from a clean copy ("down" in the [README](README.md)).
