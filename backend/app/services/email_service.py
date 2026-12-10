"""Outgoing email over SMTP, plus the account emails FlowMart sends.

Without SMTP_HOST set, outside production, emails are written to the server
log instead of sent, so verification links and login codes can be tested
locally.
"""

import html
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

from ..core.config import settings

log = logging.getLogger("flowmart.email")


class EmailError(Exception):
    pass


def is_configured() -> bool:
    return bool(settings.smtp_host and (settings.mail_from_email or settings.smtp_username))


def send_email(to: str, subject: str, text: str, html_body: str) -> None:
    if not is_configured():
        if settings.environment == "production":
            raise EmailError("Email is not configured")
        log.warning("SMTP is not configured; email not sent.\nTo: %s\nSubject: %s\n\n%s", to, subject, text)
        print(f"\n===== EMAIL (not sent: SMTP not configured) =====\nTo: {to}\nSubject: {subject}\n\n{text}\n=================================================\n", flush=True)
        return

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = formataddr((settings.mail_from_name, settings.mail_from_email or settings.smtp_username))
    message["To"] = to
    message.set_content(text)
    message.add_alternative(html_body, subtype="html")

    try:
        if settings.smtp_use_ssl:
            server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=15,
                                      context=ssl.create_default_context())
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15)
        with server:
            if settings.smtp_use_tls and not settings.smtp_use_ssl:
                server.starttls(context=ssl.create_default_context())
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password or "")
            server.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:
        log.error("Sending email to %s failed: %s", to, exc)
        raise EmailError("Could not send email") from exc


def _layout(title: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html><body style="margin:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #dbeafe;border-radius:16px;padding:32px">
        <tr><td>
          <p style="margin:0 0 24px;font-size:20px;font-weight:800">FLOW<span style="color:#2563eb">MART</span></p>
          <h1 style="margin:0 0 12px;font-size:20px">{html.escape(title)}</h1>
          {body_html}
          <p style="margin:32px 0 0;font-size:12px;color:#64748b">If you didn't request this, you can ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""


def send_verification_email(to: str, name: str, link: str) -> None:
    hours = settings.email_verification_expire_hours
    text = (f"Hi {name},\n\nWelcome to FlowMart! Confirm your email address to activate your account:\n\n"
            f"{link}\n\nThis link expires in {hours} hours.")
    body = f"""
      <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#475569">Hi {html.escape(name)},<br>Welcome to FlowMart! Confirm your email address to activate your account.</p>
      <p style="margin:0 0 20px"><a href="{html.escape(link)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px">Verify email</a></p>
      <p style="margin:0;font-size:12px;line-height:18px;color:#64748b">This link expires in {hours} hours. If the button doesn't work, copy this link into your browser:<br><a href="{html.escape(link)}" style="color:#2563eb;word-break:break-all">{html.escape(link)}</a></p>"""
    send_email(to, "Verify your FlowMart email", text, _layout("Verify your email", body))


def send_password_reset_email(to: str, name: str, link: str) -> None:
    minutes = settings.password_reset_expire_minutes
    text = (f"Hi {name},\n\nWe received a request to reset your FlowMart password. Choose a new password here:\n\n"
            f"{link}\n\nThis link expires in {minutes} minutes and can be used once. "
            "If you didn't ask for this, ignore this email; your password won't change.")
    body = f"""
      <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#475569">Hi {html.escape(name)},<br>We received a request to reset your FlowMart password.</p>
      <p style="margin:0 0 20px"><a href="{html.escape(link)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px">Reset password</a></p>
      <p style="margin:0;font-size:12px;line-height:18px;color:#64748b">This link expires in {minutes} minutes and can be used once. Your password won't change unless you open it and choose a new one.<br>If the button doesn't work, copy this link into your browser:<br><a href="{html.escape(link)}" style="color:#2563eb;word-break:break-all">{html.escape(link)}</a></p>"""
    send_email(to, "Reset your FlowMart password", text, _layout("Reset your password", body))


def send_login_otp_email(to: str, name: str, otp: str) -> None:
    minutes = settings.login_otp_expire_minutes
    text = (f"Hi {name},\n\nYour FlowMart login code is: {otp}\n\nIt expires in {minutes} minutes. "
            "Never share this code with anyone.")
    body = f"""
      <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#475569">Hi {html.escape(name)}, use this code to finish logging in:</p>
      <p style="margin:0 0 20px;font-size:32px;font-weight:800;letter-spacing:8px;color:#2563eb">{otp}</p>
      <p style="margin:0;font-size:12px;line-height:18px;color:#64748b">The code expires in {minutes} minutes. Never share it with anyone; FlowMart will never ask you for it.</p>"""
    send_email(to, f"Your FlowMart login code: {otp}", text, _layout("Your login code", body))
