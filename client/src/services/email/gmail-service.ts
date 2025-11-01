// // client/src/services/email/gmail-service.ts
// import nodemailer from 'nodemailer';

// const transporter = nodemailer.createTransport({
//   service: 'gmail',
//   auth: {
//     user: process.env.GMAIL_USER,
//     pass: process.env.GMAIL_APP_PASSWORD, // Use App Password, not regular password
//   },
// });

// export async function sendEmail(options: {
//   to: string;
//   subject: string;
//   html: string;
//   text: string;
// }) {
//   try {
//     const info = await transporter.sendMail({
//       from: process.env.GMAIL_USER,
//       ...options,
//     });
//     return { success: true, messageId: info.messageId };
//   } catch (error) {
//     console.error('Email error:', error);
//     return { success: false, error };
//   }
// }