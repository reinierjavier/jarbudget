# Household JAR – Phase 1 (iOS and Android)

React Native + Expo + TypeScript, with local SQLite storage. One codebase builds both platforms. Requirements are in `Household JAR PRD v1.8.1.pdf`.

## Run it

    npm install
    npx expo start            # scan the QR code with the Expo Go app on iPhone or Android
    npx expo run:ios          # native iOS build (requires Xcode on a Mac)
    npx expo run:android      # native Android build (requires Android Studio)

Use Node.js 22.13 or later in the 22.x line, or 24.3 or later; Expo SDK 58 does not support Node.js 20. Run `npm run typecheck` to check types.

## What is built

- Accounts: add, rename, and reorder accounts with a persistent order; an opening balance is recorded as an opening transaction to Unallocated Funds; expand an account to see its split across JARs.
- Credit cards: add, edit name and due day, and reorder. Card purchases are recorded without moving money until paid. Pay card by choosing the paying account and unpaid charges; paid charges stay locked until the card payment is deleted, which restores them to unpaid.
- JARs: rollover or fixed-payment types, one Budget JAR, monthly targets, and archive or restore by effective month with history and balances kept. Unallocated Funds cannot be edited, archived, or made the Budget JAR.
- Income, with optional allocation across JARs and the remainder to Unallocated Funds. Income can be edited.
- Expenses charged to an account or a credit card, and to a JAR (or Unallocated). Categories appear only when the Budget JAR is chosen. Expenses can be edited unless they belong to a paid card charge.
- Transfers between accounts, where you choose the source JAR and the destination JAR (no pro-rata split). Move money between JARs inside one account without changing account balances.
- Debt tracking with people: one Debt JAR per person, expenses paid by a person, repayments recorded by settling selected unpaid transactions, unpaid card charges per person, person history, settled-person archiving, and "owed to you" / "you owe" totals on Home.
- Budget screen: monthly budget, spent, remaining, and status for the Budget JAR; category budgets set from a chosen month onward; expenses shown by date or grouped by category.
- Activity by month, with delete. Every balance is recalculated from the ledger, so deletion stays consistent. Deleted records are kept for a future activity log.
- Backup: export a JSON backup through the share sheet, and restore from a backup file. A restore replaces all data, after saving a safety copy of the current data to the app's documents folder.
- Centavo precision throughout (integers), MM-DD-YYYY display, ISO storage, and light and dark themes that follow the device setting.
- Negative account and JAR balances are allowed and shown clearly. Transfers, move money, and card payments are not blocked for going negative.
- Schema changes are applied as numbered migrations.

## Design notes

- Money is stored as integer centavos. No floating-point math touches amounts.
- Cash movements write postings per account and JAR. Debt-only changes use separate `debt_postings`, so an expense paid by another person does not change household cash. Account balances and household cash totals remain sums of account postings.
- Deleting a transaction removes its account and debt postings and marks the record deleted.

## Not built yet (PRD v1.8.1, section 8)

- Month-end JAR balances in the JARs view.
- Balance adjustment (FR-028).
- Reminders (FR-032), the onboarding checklist, and a time-zone setting.
- Native date picker. Dates are typed in with an MM-DD-YYYY mask. The `@react-native-community/datetimepicker` package is installed but not used yet.
- Automated tests for ledger invariants. The only check is `npm run typecheck`.
- Planned supporting libraries: Zod validation, Zustand, React Hook Form, Drizzle, and Maestro tests.

## Known issues

- Editing a JAR's name or type changes it in every month. PRD 4.3 says these edits apply from the chosen month onward. Only the monthly target is month-scoped today.
- Settling debt transactions is blocked when the selected amount exceeds the person's current balance. PRD section 3 says balances may go negative, so this rule needs a decision.

## Verification status

`npm install` and `npm run typecheck` have been verified. A native build, a simulator run, and a run on a physical device have not been performed. Backup and restore, and the debt flows, have not been tested on a device.