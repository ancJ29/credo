# extra

> **Decided** 2026-10-29: the machine's decision for every record a client's UI shows, written with
> the employee list's first group ([the plan](../plans/2026-10-29-employee-list.md#extra)). The
> human asked that a client's own logic customise the UI without breaking the BFF.
> **Last amended** 2026-12-06, by the memo review of the code.

## At a glance

**Data a client's own logic owns goes in `extra`; anything the server must trust gets a typed field.**
A client's request changes the UI first and the BFF never.

```mermaid
flowchart LR
  val["a value a client<br/>wants on a record"] --> q{"must the BFF or<br/>c-storage trust it?"}
  q -- no --> extra["extra<br/>a JSON object<br/>on the record"]
  q -- yes --> typed["a typed field,<br/>in a change of its own"]
```

- **What `extra` is:** a JSON object on a person, a department, a position, the staff setup, a customer, a product, an order and a delivery request.
- **Its bound:** 8 KB as JSON, five levels, no key `__proto__`, `constructor` or `prototype`.
- **What leaves it:** a field the BFF or c-storage reasons about. **The one key the BFF owns** is a person's `isDeleted`, set by the delete alone.

## The rules

- **The schema is `extraSchema` in `shared/src/extra.ts`**, the one home of the bound. The BFF
  checks nothing else about `extra` on a customer, product, order, delivery request, department,
  position or the setup: it stores it and returns it as it came. Each reader defaults it to `{}`, so a
  record written before the field existed still parses. **A person's `extra` is the one exception**
  (`shared/src/staff.ts`'s `keptPerson` on a save, `personFor` on every reply): a person's second phone
  (`personalPhone`) is kept from the stored record unless the company's switch is on and a value was
  sent, and is left out of every reply while the switch is off; the old personal keys (`birthDate`,
  `startDate`, `address`) move out of `extra` into `personal`, unless a field of the company's own holds that key (`shared/src/staff.ts`'s `unheldOldKeys`), which then stays in `extra`; and `isDeleted` is the BFF's own, below.
- **A save replaces `extra` whole,** a person's apart from the keys above. The form starts from the stored object, so a key it does not
  show survives, and an emptied field removes its own key. `extra` is part of the record, so its
  bytes are in the record's tag: a save over a changed one is a 409. *Rejected:* a merge on the BFF,
  which would need to know which keys are the form's.
- **The check runs on the input as it came.** A parse that copied the object first would drop a key
  named `__proto__` instead of refusing it.
- **A field the server must trust leaves `extra` in a change of its own:** the code, the name, the
  links to a department and a position, the permissions and the archive are typed. *Why:* a value in
  `extra` is whatever the browser sent.
- **The one trusted key kept in `extra` is a person's `isDeleted`** (`shared/src/fields.ts`'s
  `DELETED_KEY`). *Why it is safe:* no request can set it. Only the delete sets it
  (`bff/src/records/staff-records.ts`'s `deleteEmployee`, from `bff/src/routes/staff-delete.ts`), a save
  drops the one that was sent and keeps the stored one, a field of the company's own cannot take the
  name (`shared/src/fields.ts`'s `fieldKeyIsValid`), and `shared/src/staff.ts`'s `isDeleted` hides the
  person from every list and answers 404 ([the delete](bff.md#a-persons-delete-keeps-the-record-and-hides-it-and-every-call-on-them-is-a-404)).
- **Where a client's own *behaviour* goes is [the divergence memo](divergence-and-caching.md#1-where-a-clients-difference-lands)'s (its section 1), not this memo's.** Here
  only the data half holds: data stays in `extra`, behaviour in the display layer, and the store and
  the BFF are never forked. Nothing calls that second tier yet; it enters with the first client
  whose difference config cannot say.
- **Piece 1's settings take no `extra`.** It enters with the first client whose own setting no typed
  field holds.
