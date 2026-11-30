import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly log = new Logger(MailService.name);
  private readonly transporter = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      })
    : null;

  async send(to: string, subject: string, text: string): Promise<'SENT' | 'SKIPPED' | 'FAILED'> {
    if (!this.transporter) return 'SKIPPED';
    try {
      await this.transporter.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
      return 'SENT';
    } catch (e) {
      this.log.error(`Envoi email échoué : ${(e as Error).message}`);
      return 'FAILED';
    }
  }
}
