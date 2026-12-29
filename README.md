# Household JAR – Phase 1 (iOS and Android)

React Native + Expo + TypeScript, with local SQLite storage. One codebase builds both platforms. Requirements are in `Household JAR PRD v1.8.1.pdf`.

## Run it

    npm install
    npx expo start            # scan the QR code with the Expo Go app on iPhone or Android
    npx expo run:ios          # native iOS build (requires Xcode on a Mac)
    npx expo run:android      # native Android build (requires Android Studio)

Use Node.js 22.13 or later in the 22.x line, or 24.3 or later; Expo SDK 58 does not support Node.js 20. The test suite uses Node's built-in SQLite, so the same Node versions apply.

## Check and test

    npm run typecheck         # TypeScript check of the app code
    npm test                  # money-flow and parser tests

`npm test` runs the real code in `src/` against an in-memory SQLite database. It does not start the app. `tests/ledger.test.ts` covers the transaction layer (income, expenses, cards, debt settlements, transfers, edits, delete and undo, archiving). `tests/parser-and-money.test.ts` covers money parsing and formatting, dates, budget status, and the quick-entry parser. After each ledger scenario, the suite checks the ledger rules (balances match postings, card payments equal their charges, deleted records have no postings, and debt totals reconcile).

Node's SQLite module prints an "experimental" warning when the tests run. This is expected.

## What is built

- Accounts: add, rename, and reorder accounts with a persistent order; an opening balance is recorded as an opening transaction to Unallocated Funds; expand an account to see its split across JARs.
- Credit cards: add, edit name and due day, and reorder. Card purchases are recorded without moving money until paid. Pay card by choosing the paying account and unpaid charges; paid charges stay locked until the card payment is deleted, which restores them to unpaid.
- JARs: rollover or fixed-payment types, one Budget JAR, monthly targets, and archive or restore by effective month with history and balances kept. Unallocated Funds cannot be edited, archived, or made the Budget JAR.
- Income, with optional allocation across JARs and the remainder to Unallocated Funds. Income can be edited.
- Expenses charged to an account or a credit card, and to a JAR (or Unallocated). Categories appear only when the Budget JAR is chosen. Expenses can be edited unless they belong to a paid card charge or a settled debt item.
- Transfers between accounts, where you choose the source JAR and the destination JAR (no pro-rata split). Move money between JARs inside one account without changing account balances.
- Debt tracking with people: one Debt JAR per person, expenses paid by a person, repayments recorded by settling selected unpaid transactions, unpaid card charges per person, person history, settled-person archiving, and "owed to you" / "you owe" totals on Home. Settling does not have to match the person's balance exactly, so a balance can go negative.
- Budget screen: monthly budget, spent, remaining, and status for the Budget JAR; category budgets set from a chosen month onward; expenses shown by date or grouped by category.
- Quick entry: a short phrase such as `500 landers gcash` becomes an expense. It understands an amount, a note, a date (`yesterday`, `MM-DD-YYYY`, or `YYYY-MM-DD`), an account or card name, and a category. Card words such as `cc` select a card. When a phrase names two accounts, or `cc` could mean more than one card, the confirmation sheet asks which one. A date that is not real (for example `13-40-2026`) stops the save with a message.
- Activity by month, with delete and a five-second undo. Every balance is recalculated from the ledger, so deletion stays consistent. Deleted records are kept for a future activity log.
- Backup: export a JSON backup through the share sheet, and restore from a backup file. A restore replaces all data, after saving a safety copy of the current data to the app's documents folder.
- Centavo precision throughout (integers), MM-DD-YYYY display, ISO storage, and light and dark themes that follow the device setting.
- Negative account and JAR balances are allowed and shown clearly. Transfers, move money, card payments, and debt settlements are not blocked for going negative.
- Schema changes are applied as numbered migrations.

## Rules the ledger enforces

- A JAR can be archived only when its balance is zero across all transactions, and it has no unpaid card charges. Settle a person's balance and resolve their unpaid card charges before archiving them.
- New income allocations, expenses, transfers, and moves can only use a JAR that is active in the transaction's month. An old expense in a JAR that has since been archived must be saved into an active JAR.
- Income allocations cannot be negative, and allocations cannot add up to more than the income.
- A Debt JAR can never be the regular JAR of an expense or receive a cash allocation or transfer.
- A deleted income or expense cannot be edited, so deleted money cannot come back.
- An undo is refused, with no change to the data, if the deleted card payment or settlement can no longer be put back cleanly. This happens when its charges or items have been paid or settled again.

## Design notes

- Money is stored as integer centavos. No floating-point math touches amounts.
- Cash movements write postings per account and JAR. Debt-only changes use separate `debt_postings`, so an expense paid by another person does not change household cash. Account balances and household cash totals remain sums of account postings.
- Deleting a transaction removes its account and debt postings and marks the record deleted.

## Not built yet (PRD v1.8.1, section 8)

- Month-end JAR balances in the JARs view.
- Balance adjustment (FR-028).
- Reminders (FR-032), the onboarding checklist, and a time-zone setting.
- Native date picker. Dates are typed in with an MM-DD-YYYY mask. The `@react-native-community/datetimepicker` package is installed but not used yet.
- Planned supporting libraries: Zod validation, Zustand, React Hook Form, Drizzle, and Maestro UI tests.
- UI tests. The test suite covers the data layer and parser, not the screens.

## Known issues

- Editing a JAR's name or type changes it in every month. PRD 4.3 says these edits apply from the chosen month onward. Only the monthly target is month-scoped today.
- Backup and restore have not been tested on a device (they need the phone's file APIs, which the test suite does not cover).

## Verification status

- `npm install`, `npm run typecheck`, and `npm test` pass (run on Node.js 22.24.0 in the development sandbox; `npm test` should also be run on the developer's Node 26 setup).
- The test suite covers 165 checks: 88 for the transaction layer and 77 for money, dates, budget status, and quick entry.
- Not performed: a native build, a simulator run, and a run on a physical device. Backup and restore, and the debt flows on the screens, have not been tested on a device.
