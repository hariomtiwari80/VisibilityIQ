import nodemailer from 'nodemailer'
const smtpPort=Number(process.env.SMTP_PORT || 587)

const transporter=nodemailer.createTransport({
    host:process.env.SMTP_HOST,
    port:smtpPort,
    secure: smtpPort === 465,
    auth: {
        user:process.env.SMTP_USER,
        pass:process.env.SMTP_PASS,
    },
});


export const sendEmail=async(to,subject,html)=>{
    if(
        !process.env.SMTP_HOST ||
        !process.env.SMTP_USER ||
        !process.env.SMTP_PASS ||
        !process.env.EMAIL_FROM
    ){
        throw new Error('SMTP_HOST, SMTP_USER, SMTP_PASS and EMAIL_FROM must be configured.')
    }

    await transporter.sendMail({
        from:process.env.EMAIL_FROM,
        to,
        subject,
        html
    })
}
