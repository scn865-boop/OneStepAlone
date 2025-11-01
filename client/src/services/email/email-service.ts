import { Resend } from "resend";

if (!process.env.RESEND_API_KEY) {
  throw new Error("Missing RESEND_API_KEY in environment");
}
if (process.env.NODE_ENV === "development") {
  console.log("RESEND_API_KEY loaded:", process.env.RESEND_API_KEY);
}
const resend = new Resend(process.env.RESEND_API_KEY);

// wherever SendInvitationEmailParams is defined
export interface SendInvitationEmailParams {
  to: string;
  organizationName: string;
  inviteLink: string;
  role: string;
  expiresAt: string;
  inviterName: string;
  token?: string;
}

interface SendWelcomeEmailParams {
  to: string;
  organizationName: string;
  userName: string;
  dashboardLink: string;
}

export class EmailService {
  static async sendInvitationEmail({
    to,
    organizationName,
    inviteLink,
    role,
    expiresAt,
    inviterName = "The team",
  }: SendInvitationEmailParams): Promise<{ success: boolean; error?: string }> {
    try {
      const expiryDate = new Date(expiresAt).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      const response = await resend.emails.send({
        from: process.env.EMAIL_FROM || "noreply@yourdomain.com",
        to: [to],
        subject: `You've been invited to join ${organizationName}`,
        html: this.getInvitationEmailHTML({
          organizationName,
          inviteLink,
          role,
          expiryDate,
          inviterName,
        }),
        text: this.getInvitationEmailText({
          organizationName,
          inviteLink,
          role,
          expiryDate,
          inviterName,
        }),
      });

      if ("error" in response && response.error) {
        console.error("Email send error:", response.error);
        return { success: false, error: response.error.message };
      }

      if (process.env.NODE_ENV === "development") {
        console.log("Email sent successfully:", response);
      }

      return { success: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("Email service error:", message);
      return { success: false, error: message };
    }
  }

  static async sendWelcomeEmail({
    to,
    organizationName,
    userName,
    dashboardLink,
  }: SendWelcomeEmailParams): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await resend.emails.send({
        // from: process.env.EMAIL_FROM || 'noreply@yourdomain.com',
        from: "onboarding@resend.dev",
        to: [to],
        subject: `Welcome to ${organizationName}!`,
        html: `
  <!DOCTYPE html>
  <html>
  <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
    <h1>Welcome to ${organizationName}! 🎉</h1>
    <p>Hi ${userName},</p>
    <p>Welcome aboard! You've successfully joined ${organizationName}.</p>
    <p>Get started by visiting your dashboard:</p>
    <a href="${dashboardLink}" style="display: inline-block; padding: 12px 24px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 6px; margin: 16px 0;">
      Go to Dashboard
    </a>
    <p>If you have any questions, feel free to reach out to your team admin.</p>
    <p>Best regards,<br>The ${organizationName} Team</p>
  </body>
  </html>
          `.trim(),
        text: `Welcome to ${organizationName}!\n\nHi ${userName},\n\nWelcome aboard! You've successfully joined ${organizationName}.\n\nVisit your dashboard: ${dashboardLink}\n\nBest regards,\nThe ${organizationName} Team`,
      });

      if ("error" in response && response.error) {
        console.error("Welcome email error:", response.error);
        return { success: false, error: response.error.message };
      }

      return { success: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("Welcome email service error:", message);
      return { success: false, error: message };
    }
  }
  private static getInvitationEmailHTML({
    organizationName,
    inviteLink,
    role,
    expiryDate,
    inviterName,
    token,
  }: {
    organizationName: string;
    inviteLink: string;
    role: string;
    expiryDate: string;
    inviterName: string;
    token?: string;
  }): string {
    return `
    <!DOCTYPE html>
    <html>
      <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #1e293b;">Welcome to ${organizationName}</h1>
        <p>${inviterName} invited you to join as <strong>${role}</strong>.</p>
        <p>This invitation expires on <strong>${expiryDate}</strong>.</p>

        <p style="margin-top: 24px;">Click below to join your workspace:</p>
        <a href="${inviteLink}" style="display: inline-block; padding: 12px 24px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 6px; margin: 16px 0;">
          Join ${organizationName}
        </a>

        ${
          token
            ? `<p style="margin-top: 24px;">Or paste this invite code into the login page:</p>
               <pre style="background-color: #f3f4f6; padding: 12px; border-radius: 6px; font-size: 16px;">${token}</pre>`
            : ""
        }

        <p style="margin-top: 32px; font-size: 14px; color: #64748b;">
          If you didn’t expect this invitation, you can safely ignore this email.
        </p>

        <p style="margin-top: 32px; font-size: 12px; color: #94a3b8;">
          &copy; ${new Date().getFullYear()} ${organizationName}. All rights reserved.
        </p>
      </body>
    </html>
  `.trim();
  }

  private static getInvitationEmailText({
    organizationName,
    inviteLink,
    role,
    expiryDate,
    inviterName,
  }: {
    organizationName: string;
    inviteLink: string;
    role: string;
    expiryDate: string;
    inviterName: string;
  }): string {
    return `
  You're Invited to Join ${organizationName}!

  Hi there,

  ${inviterName} has invited you to join ${organizationName} as a ${role}.

  Organization: ${organizationName}
  Role: ${role}
  Expires: ${expiryDate}

  Click the link below to accept this invitation:
  ${inviteLink}

  This invitation will expire on ${expiryDate}. If you didn't expect this invitation, you can safely ignore this email.

  © ${new Date().getFullYear()} ${organizationName}. All rights reserved.
      `.trim();
  }
}
