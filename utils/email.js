// utils/email.js (Ghumly Branded)
const nodemailer = require("nodemailer");

// Create transporter with your email service credentials
const createTransporter = () => {
  return nodemailer.createTransport({
    // For Gmail
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER, // Your email
      pass: process.env.EMAIL_PASS, // Your app password
    },
  });
};

// Main function to send emails
const sendEmail = async (to, subject, html, text = "") => {
  try {
    const transporter = createTransporter();

    const mailOptions = {
      from: `"Ghumly - Your Travel Companion 🌍" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
      text,
    };

    const result = await transporter.sendMail(mailOptions);
    console.log("Email sent successfully:", result.messageId);
    return { success: true, messageId: result.messageId };
  } catch (error) {
    console.error("Error sending email:", error);
    return { success: false, error: error.message };
  }
};

// Send booking confirmation email to user
const sendBookingConfirmationEmail = async (
  userEmail,
  userName,
  bookingDetails
) => {
  try {
    const { bookingId, tourTitle, agency, startDate, totalAmount, duration } = bookingDetails;

    const emailTemplate = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #2563eb; margin-bottom: 10px;">🌍 Ghumly</h1>
          <h2 style="color: #16a34a; margin-bottom: 10px;">Booking Confirmed! ✅</h2>
          <p style="color: #666; font-size: 16px;">Your adventure is all set!</p>
        </div>
        
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 12px; margin-bottom: 30px; color: white;">
          <h3 style="margin: 0 0 20px 0;">Booking Details</h3>
          <div style="background: rgba(255,255,255,0.1); padding: 20px; border-radius: 8px;">
            <p style="margin: 5px 0;"><strong>Booking ID:</strong> ${bookingId}</p>
            <p style="margin: 5px 0;"><strong>Tour:</strong> ${tourTitle}</p>
            <p style="margin: 5px 0;"><strong>Agency:</strong> ${agency}</p>
            <p style="margin: 5px 0;"><strong>Duration:</strong> ${duration}</p>
            <p style="margin: 5px 0;"><strong>Start Date:</strong> ${new Date(startDate).toLocaleDateString()}</p>
            <p style="margin: 5px 0;"><strong>Total Amount:</strong> ₹${totalAmount}</p>
          </div>
        </div>
        
        <div style="text-align: center; margin-bottom: 30px;">
          <p style="color: #333; margin-bottom: 20px;">Hello ${userName},</p>
          <p style="color: #666; line-height: 1.6;">
            Your booking has been confirmed! The travel agency will contact you soon with further details about your upcoming trip.
          </p>
        </div>
        
        <div style="text-align: center; color: #999; font-size: 12px;">
          <p>Thank you for choosing Ghumly for your travel needs!</p>
          <p>Have questions? Contact us anytime.</p>
        </div>
      </div>
    `;

    return await sendEmail(
      userEmail,
      `Booking Confirmed - ${tourTitle} 🎉`,
      emailTemplate
    );
  } catch (error) {
    console.error("Error sending booking confirmation email:", error);
    return { success: false, error: error.message };
  }
};

module.exports = {
  sendEmail,
  sendBookingConfirmationEmail,
};