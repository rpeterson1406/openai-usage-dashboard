import { createApp } from "./app.js";
import { startSpendAlertScheduler } from "./alerts.js";

const PORT = process.env.PORT || 3001;
const app = createApp();

app.listen(PORT, () => {
  console.log(`OpenAI Usage Dashboard running at http://localhost:${PORT}`);
  if (!process.env.OPENAI_ADMIN_KEY) {
    console.warn("Warning: OPENAI_ADMIN_KEY is not set. Add it to .env to fetch data.");
  }
  if (process.env.VERCEL !== "1") {
    startSpendAlertScheduler();
  }
});
