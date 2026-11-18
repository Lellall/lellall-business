// Sends the website contact form to the Lellall inbox through Zoho Mail.
// The Zoho login is NOT in this file. It is set in Netlify:
//   Site settings > Environment variables
//     ZOHO_SMTP_USER  the Zoho mailbox that sends the email (for example ceo@lellall.net)
//     ZOHO_SMTP_PASS  an app-specific password made in Zoho (never the normal password)
//     ZOHO_SMTP_HOST  optional, defaults to smtp.zoho.com (use smtp.zoho.eu or smtp.zoho.in if your account is there)
//     INQUIRY_TO      optional, defaults to ceo@lellall.net
const nodemailer = require("nodemailer");

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const json = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// Builds the email from the form fields. Returns null when the fields are not valid.
const buildMail = (input, to, from) => {
  const name = clean(input.name, 120);
  const email = clean(input.email, 200);
  const phone = clean(input.phone, 40);
  const message = clean(input.message, 5000);
  if (name.length < 2 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || message.length < 10) return null;
  const lines = [`Name: ${name}`, `Email: ${email}`, `Phone: ${phone || "not given"}`, "", message];
  return {
    from: `"Lellall website" <${from}>`,
    to,
    replyTo: `"${name.replace(/["\r\n]/g, "")}" <${email}>`,
    subject: `New website inquiry from ${name.replace(/[\r\n]/g, " ")}`,
    text: lines.join("\n"),
    html: `<p><b>Name:</b> ${esc(name)}<br><b>Email:</b> ${esc(email)}<br><b>Phone:</b> ${esc(phone || "not given")}</p><p style="white-space:pre-wrap">${esc(message)}</p>`,
  };
};

exports.buildMail = buildMail;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { ok: false });
  const user = process.env.ZOHO_SMTP_USER;
  const pass = process.env.ZOHO_SMTP_PASS;
  if (!user || !pass) return json(500, { ok: false, error: "Email is not set up yet." });

  let input;
  try { input = JSON.parse(event.body || "{}"); } catch { return json(400, { ok: false }); }
  const mail = buildMail(input, process.env.INQUIRY_TO || "ceo@lellall.net", user);
  if (!mail) return json(400, { ok: false, error: "Please check the form." });

  try {
    const transport = nodemailer.createTransport({
      host: process.env.ZOHO_SMTP_HOST || "smtp.zoho.com",
      port: 465,
      secure: true,
      auth: { user, pass },
    });
    await transport.sendMail(mail);
    return json(200, { ok: true });
  } catch (err) {
    console.error("inquiry email failed:", err && err.code ? err.code : "unknown error");
    return json(502, { ok: false, error: "Could not send." });
  }
};
