# Paisa Trace

A shop sells ₹1,00,000 and the bank shows less. Paisa Trace explains the difference and lists what to chase.

Independent demo, not a Razorpay product. The sample data is synthetic, and the CSV format is a simplified one defined here, not an official Razorpay export.

## What it does
- Matches orders, settlements and a bank statement
- Splits the gap into fees, GST, refunds, chargebacks, unsettled and missing money
- Flags overdue orders, amount mismatches, high fees, short or missing bank credits and double charges
- Answers questions in English or Hinglish and drafts support tickets with Claude

## Design choice
Code does all the arithmetic, in integer paise. The AI only explains figures the server has recomputed, so it is not asked to do any maths.

## Run it
    npm install
    cp .env.example .env.local   # add your Claude API key
    npm run dev                  # http://localhost:3000
    npm test

## Deploy on Vercel
1. Push this folder to GitHub.
2. In Vercel, import the repository.
3. Add `ANTHROPIC_API_KEY` under Settings, Environment Variables, then deploy.

## CSV columns
- orders: order_id, date (YYYY-MM-DD), amount, payment_id. List paid orders only.
- settlements: type (payment, refund, adjustment), order_id, amount, fee (including GST), tax, utr
- bank: date, utr, credit

## Limits
- Assumes a 2% fee and a 3 day settlement cycle (constants in `lib/reconcile.ts`).
- "Today" is taken as the latest date in the bank statement.
- The rate limit is per server instance, so set a spend limit on the API key too.

## Next
Read real Razorpay exports, support per-method fee rates, and check AI answers against a test set.
