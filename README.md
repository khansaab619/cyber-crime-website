# CyberShield First Response

An independently branded, local-only citizen-assistance landing page with a guided report-drafting assistant. It is **not affiliated with the Government of India**, cannot file complaints, and never automates or accesses the official portal. For official complaints, use [cybercrime.gov.in](https://cybercrime.gov.in) or call **1930**.

## Run locally

1. Install [Node.js 18+](https://nodejs.org/), then create a `.env` file in the project root containing your Groq key:

   ```env
   GROQ_API_KEY=your_groq_api_key
   ```

2. In this project folder, install and start the app:

   ```bash
   npm install
   npm start
   ```

3. Open `http://localhost:3000` in your browser. Use **Start Guided Report**; the assistant is embedded in the same page. Do not open `index.html` directly if you need chat—the backend must serve it. The backend calls Groq's `openai/gpt-oss-20b` model using the key from `.env`.

## Privacy and safety

The browser creates a random local session ID. Conversations and drafts are saved only in `server/local-reports.json` on this computer; this is sensitive PII and must not be cloud-synced or committed. The assistant blocks OTPs, passwords, PIN/CVV and likely full card numbers. Provide only relevant identifiers such as transaction/UTR IDs or the last four card digits.

The report is a draft for your review only. The final action always remains yours: submit it yourself at `cybercrime.gov.in`. For financial fraud, call 1930 immediately while preparing the draft.

## Guided-report completion

The assistant prioritizes five core facts: what happened, date/time, approximate loss, how the scammer contacted the victim, and payment method. It automatically produces a reviewable draft as soon as those are collected, or after five user answers at the latest. Missing nonessential details are clearly marked as “Not provided.”

## API configuration

`.env` is excluded from Git so the API key cannot be committed. The browser never receives the key: only the local Express backend sends requests to Groq.
