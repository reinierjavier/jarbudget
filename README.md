# Household JAR – Phase 1 (iOS and Android)

React Native + Expo + TypeScript, with local SQLite storage. One codebase builds both platforms.

## Run it

    npm install
    npx expo start            # scan the QR code with the Expo Go app on iPhone or Android
    npx expo run:ios          # native iOS build (requires Xcode on a Mac)
    npx expo run:android      # native Android build (requires Android Studio)

Use Node.js 22.13 or later in the 22.x line, or 24.3 or later; Expo SDK 58 does not support Node.js 20. Run `npm run typecheck` to check types.

## What is built

- Accounts with a current balance, editable account and credit card details, persistent account ordering, a per-JAR split when expanded, and transfers that choose the JAR to move.
- JARs: rollover or fixed-payment, a Manage JARs screen for selecting one Budget JAR, editing monthly targets, and archiving or restoring JARs by effective month while preserving history and balances.
- Income, with optional allocation across JARs and the remainder to Unallocated Funds.
- Expenses charged to an account and a JAR (or Unallocated). Categories appear when the Budget JAR is chosen.
- Debt tracking through named Debt JARs, including expenses paid by either side, repayments that stay out of income and expense totals, repayments collected by selecting whole unpaid transactions, unpaid labels, unpaid card charges, person history, settled-person archiving, and Home totals.
- Moving money between JARs within one account, without changing account balances.
- Budget screen: monthly budget, spent, remaining, status, and category budgets set from a chosen month onward.
- Activity by month, with delete. Every balance is recalculated from the ledger, so deletion is always consistent.
- Centavo precision throughout (integers), MM-DD-YYYY dates, light and dark themes (follows the device setting).

## Design notes

- Money is stored as integer centavos. No floating-point math touches amounts.
- Cash movements write postings per account and JAR; Debt JAR-only changes use separate debt postings so expenses paid by another person do not alter household cash. Account balances and household cash totals remain sums of account postings.
- Deleting a transaction removes its account and debt postings and marks the record deleted. The row is kept for a future activity log.

## Not built yet (from the PRD Phase 1 list)

- Editing existing transactions (delete and re-enter for now).
- Credit cards and card payments (FR-040).
- Balance adjustment (FR-028), JAR archive and restore (FR-027), and the Cover-from prompt.
- Month-end JAR balances in the monthly view.
- Backup export and restore (FR-034). Back up before reinstalling.
- Reminders (FR-032), the onboarding checklist, a calendar date picker, and a time-zone setting.
- Supporting libraries from the planned stack: Zod validation, Zustand, React Hook Form, Drizzle, and Maestro tests.

## Verification status

`npm install` and `npm run typecheck` have been verified. A native build or simulator run has not been performed.

# jarbudget