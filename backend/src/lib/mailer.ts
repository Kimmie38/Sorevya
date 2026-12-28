import { config } from "../config.js";

type Mail = { to: string; subject: string; text: string; html?: string };

/** Send an email. 'console' logs it (dev); 'resend' uses the Resend HTTP API. */
export async function sendMail(mail: Mail) {
  if (config.MAIL_DRIVER === "console") {
    console.log(`\n📧 To: ${mail.to}\n   Subject: ${mail.subject}\n   ${mail.text.replace(/\n/g, "\n   ")}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: config.MAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html ?? textToHtml(mail.text) }),
  });
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${await res.text()}`);
}

function textToHtml(t: string) {
  const esc = t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linked = esc.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" style="color:#9c0cb4">$1</a>');
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#2a0838;max-width:520px">${linked.replace(/\n/g, "<br>")}</div>`;
}

export const emails = {
  verifyCode: (name: string, code: string) => ({
    subject: `${code} is your Sorevya code`,
    text: `Hi ${name},\n\nYour Sorevya verification code is: ${code}\n\nIt expires in 15 minutes. If you didn't sign up, you can ignore this email.\n\nSorevya`,
  }),
  magicLink: (name: string, url: string) => ({
    subject: "Your Sorevya sign-in link",
    text: `Hi ${name},\n\nTap to sign in to Sorevya:\n${url}\n\nThe link works once and expires in 15 minutes. If you didn't ask for it, ignore this email.\n\nSorevya`,
  }),
  reset: (name: string, url: string) => ({
    subject: "Reset your Sorevya password",
    text: `Hi ${name},\n\nReset your password here:\n${url}\n\nThe link expires in 1 hour. If you didn't ask for this, your password hasn't changed.\n\nSorevya`,
  }),
  ageApproved: (name: string) => ({
    subject: "You're verified on Sorevya",
    text: `Hi ${name},\n\nOur safety team has checked your ID and you're verified. Log in to set up your profile:\n${config.APP_URL}/login\n\nYour ID photos have been deleted.\n\nSorevya`,
  }),
  ageRejected: (name: string) => ({
    subject: "We couldn't verify your age yet",
    text: `Hi ${name},\n\nWe couldn't verify your age from the photos you sent. Please log in and try again with an in-date passport, national ID card or UK driving licence, in good light:\n${config.APP_URL}/login\n\nYour ID photos have been deleted.\n\nSorevya`,
  }),
  passwordChanged: (name: string) => ({
    subject: "Your Sorevya password was changed",
    text: `Hi ${name},\n\nYour password was just changed and all other devices were signed out.\n\nIf this wasn't you, reset your password straight away and contact safety@sorevya.co.uk.\n\nSorevya`,
  }),
  sharedInvite: (inviter: string, kind: string, profileName: string, url: string) => ({
    subject: `${inviter} invited you to join "${profileName}" on Sorevya`,
    text: `Hi,\n\n${inviter} would like you to join their ${kind} profile "${profileName}" on Sorevya.\n\nEvery member of a ${kind} has their own account and passes the age check themselves. Nothing is shared until you say yes.\n\nSee the invite: ${url}\n\nIf you don't know ${inviter}, ignore this email.\n\nSorevya`,
  }),
};
