import nodemailer from "nodemailer";

function getSmtpConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return {
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  };
}

export function isEmailConfigured() {
  return Boolean(
    getSmtpConfig() &&
      process.env.ALERT_EMAIL_TO &&
      process.env.SMTP_FROM
  );
}

export async function sendSpendAlert({ date, spend, threshold }) {
  const smtp = getSmtpConfig();
  if (!smtp) {
    throw new Error("SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM in .env");
  }

  const to = process.env.ALERT_EMAIL_TO;
  const from = process.env.SMTP_FROM;
  const transporter = nodemailer.createTransport(smtp);

  const formattedSpend = spend.toFixed(4);
  const formattedThreshold = threshold.toFixed(2);

  await transporter.sendMail({
    from,
    to,
    subject: `OpenAI spend alert: $${formattedSpend} today (threshold $${formattedThreshold})`,
    text: [
      `Your OpenAI API spend for ${date} has reached $${formattedSpend}.`,
      `Alert threshold: $${formattedThreshold} per day.`,
      "",
      "This is an automated alert from your OpenAI Usage Dashboard.",
    ].join("\n"),
    html: `
      <p>Your OpenAI API spend for <strong>${date}</strong> has reached <strong>$${formattedSpend}</strong>.</p>
      <p>Alert threshold: <strong>$${formattedThreshold}</strong> per day.</p>
      <p style="color:#666;font-size:12px;">Automated alert from your OpenAI Usage Dashboard.</p>
    `,
  });
}
