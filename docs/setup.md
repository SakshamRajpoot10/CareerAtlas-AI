# Setup Guide

1. **Google Apps Script API**: Enable at https://script.google.com/home/usersettings
2. **Gemini API Key (Free Tier)**: Create at https://aistudio.google.com/apikey
3. **Tavily Search API Key (Optional, Free 1,000 credits/month)**: Create at https://app.tavily.com/home
4. **Script Properties**: In Apps Script → Project Settings → Script Properties, add:
   - `GEMINI_API_KEY`: your Gemini API key
   - `TAVILY_API_KEY`: your Tavily API key (optional)
   - `AUTOMATION_ENABLED`: `true`
   - `BATCH_SIZE`: `5`
