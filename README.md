# Paisa Trace

I built Paisa Trace to answer a shop owner's question: why did my bank get less than I sold?

This is my own demo, not a Razorpay product. I made up the sample data and the CSV format, so real Razorpay exports need changes before they load.

## What it does
- Matches orders, settlements and a bank statement
- Splits the gap into fees, GST, refunds, chargebacks, unsettled and missing money
- Flags overdue orders, amount mismatches, high fees, short or missing bank credits and double charges
- Answers questions in English or Hinglish and drafts support tickets with Claude

## Design choice
TypeScript does the maths. Claude gets the finished figures and explains them.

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
- Each server counts the rate limit on its own. Set a spend limit on your API key too.

## Next
I want to load real Razorpay exports, handle different fees for each payment method and test the AI's answers.
