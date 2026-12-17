# CareerAtlas AI — Complete Step-by-Step Setup Guide

This guide explains how anyone can download **CareerAtlas AI** from GitHub and deploy their own **24/7 live Google Sheets recruitment intelligence system**—either **automatically using Antigravity IDE** or **manually step by step**.

---

## Option A: Automated Setup Using Antigravity IDE (Fastest)

1. Go to https://github.com/SakshamRajpoot10/CareerAtlas-AI
2. Click **Code** → **Download ZIP**, and extract the ZIP folder (for example, to `D:\CareerAtlas-AI`).
3. Open **Antigravity IDE**, click **Open Folder**, and select the extracted `CareerAtlas-AI` folder.
4. Copy and paste this exact prompt into Antigravity:

```text
Analyze this entire CareerAtlas AI project (README.md, SETUP_GUIDE.md, src/, tests/, appsscript.json, and package.json).
Your job is to help me set up and deploy this project live on my own Google Account and Google Spreadsheet so it runs 24/7 every 10 minutes.

Follow these steps:
1. Run `npm install` and `npm test` to verify all 13 local unit/integration tests pass.
2. Ask me for:
   - My target Google Spreadsheet ID (from my Google Sheet URL, with a tab named `Companies`).
   - My free Gemini API key (from https://aistudio.google.com/apikey).
   - My optional free Tavily Search API key (from https://app.tavily.com/home).
3. Update `SPREADSHEET_ID` in `src/config.js` with my Spreadsheet ID.
4. Guide me to enable the Google Apps Script API at https://script.google.com/home/usersettings, then run `npx @google/clasp login` so I can authorize it in Chrome.
5. Bind the Apps Script project to my spreadsheet using `npx @google/clasp create --parentId <MY_SPREADSHEET_ID> --title "CareerAtlas AI" --rootDir src`, ensure `.clasp.json` is at the project root with `"rootDir": "src"`, and push all files with `npx @google/clasp push -f`.
6. Help me add `GEMINI_API_KEY`, `TAVILY_API_KEY`, `AUTOMATION_ENABLED=true`, and `BATCH_SIZE=2` in Apps Script -> Project Settings -> Script Properties.
7. Run `consolidateSheetToSevenColumns` (for an existing sheet) or `restyleSpreadsheet` (for a new sheet), guide me through the Google OAuth "Allow" screen, then run `triggerDiscoveryBatch` to verify live company/HR/email insertion and `installTriggers` to activate the 10-minute cloud schedule.
8. Confirm live rows appear in my Google Sheet and report the final status.
```

---

## Option B: Manual Step-by-Step Setup (No AI Required)

### Step 1: Download & Install Prerequisites
1. **Download Node.js (v18 or newer)**: https://nodejs.org/
2. **Download & Extract the Project**:
   - Visit https://github.com/SakshamRajpoot10/CareerAtlas-AI
   - Click **Code** → **Download ZIP** and extract it to a folder on your computer.
3. Open a terminal (PowerShell or Command Prompt) inside the extracted folder and run:
   ```bash
   npm install
   npm test
   ```
   Confirm all **13/13** tests pass.

---

### Step 2: Create & Connect Your Google Spreadsheet
1. Open https://sheets.google.com and create a **Blank spreadsheet**.
2. Rename the bottom worksheet tab from `Sheet1` to **`Companies`**.
3. Copy your **Spreadsheet ID** from the browser URL:
   `https://docs.google.com/spreadsheets/d/`**`YOUR_SPREADSHEET_ID`**`/edit`
4. Open `src/config.js` in any text editor and replace `SPREADSHEET_ID` on line 6 with your own Spreadsheet ID:
   ```javascript
   var SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID';
   ```

---

### Step 3: Get Your Free API Keys
1. **Gemini API Key (Mandatory — Free Tier)**:
   - Open https://aistudio.google.com/apikey
   - Sign in with Google and click **Create API key**.
   - Copy the key (used automatically with `gemini-flash-lite-latest` via the `x-goog-api-key` header).
2. **Tavily Search API Key (Recommended — Free 1,000 credits/month, no credit card)**:
   - Open https://app.tavily.com/home
   - Sign up for free, go to **API Keys**, and copy your `tvly-...` key.

---

### Step 4: Enable Google Apps Script API & Deploy via `clasp`
1. Open https://script.google.com/home/usersettings and toggle **Google Apps Script API** to **ON**.
2. In your terminal inside the project folder, log in to `clasp`:
   ```bash
   npx @google/clasp login
   ```
   Approve the Google sign-in window that opens in your browser.
3. Create and attach the Apps Script project to your spreadsheet:
   ```bash
   npx @google/clasp create --parentId YOUR_SPREADSHEET_ID --title "CareerAtlas AI" --rootDir src
   ```
4. Verify a `.clasp.json` file exists in the **project root** (next to `package.json`) with:
   ```json
   {
     "scriptId": "YOUR_CREATED_SCRIPT_ID",
     "rootDir": "src"
   }
   ```
5. Push all 20 files to Google Apps Script:
   ```bash
   npx @google/clasp push -f
   ```

---

### Step 5: Add API Keys in Apps Script Script Properties
1. Open your Google Spreadsheet → click **Extensions** → **Apps Script**.
2. In the left sidebar, click **Project Settings** (gear icon).
3. Scroll to **Script Properties** → click **Add script property** and add:
   - `GEMINI_API_KEY` = *(your Gemini key)*
   - `TAVILY_API_KEY` = *(your Tavily key)*
   - `AUTOMATION_ENABLED` = `true`
   - `BATCH_SIZE` = `2`
4. Click **Save script properties**.

---

### Step 6: Initialize Sheet, Test Live Run & Activate 24/7 Cloud Triggers
1. In the Apps Script editor, click **Editor** (`< >` icon) and select **`scheduler.gs`**.
2. In the top function dropdown, select **`consolidateSheetToSevenColumns`** and click **Run**.
   - When prompted with **Authorization required**, click **Review permissions** → choose your Google account → **Advanced** → **Go to CareerAtlas AI (unsafe)** → **Allow**.
3. Next, select **`triggerDiscoveryBatch`** and click **Run**.
   - Check the **Execution Log** and refresh your Google Sheet—you should see new verified company rows appearing with clickable links and sequential serial numbers in Column A.
4. Finally, select **`installTriggers`** and click **Run**.
   - Click **Triggers** (alarm clock icon on the left sidebar) to confirm both triggers are active:
     - `triggerDiscoveryBatch` — **Every 10 minutes**
     - `triggerWeeklyBackup` — **Weekly**

Your **CareerAtlas AI** system is now live 24/7! You can close your browser and turn off your computer—Google Cloud will keep updating your spreadsheet automatically.

---

### Managing Automation Anytime
- **Pause / Resume / Manual Run**: Refresh your Google Sheet and use the **Recruitment Intelligence** menu in the top toolbar.
- **Private Backups**: Stored automatically in your Google Drive inside the `Recruitment_Intelligence_Private_Data` folder.
- **Troubleshooting**: See [docs/troubleshooting.md](docs/troubleshooting.md).
