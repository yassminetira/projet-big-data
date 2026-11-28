import { Injectable, NotFoundException } from '@nestjs/common';
import { Payment, Prisma } from '@prisma/client';
import { AuthUser } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { MailService } from '../core/mail.service';
import { PdfService } from '../core/pdf.service';
import { PrismaService } from '../core/prisma.service';
import { StudentsService } from '../students/students.service';
import { CreatePaymentDto, FeeDto, UpdateFeeDto, UpdatePaymentDto } from './payments.controller';

const METHOD_LABEL = { CASH: 'Espèces', TRANSFER: 'Virement', MOBILE_MONEY: 'Mobile money' } as const;
const fmt = (d: Date) => d.toLocaleDateString('fr-FR');

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService, private audit: AuditService, private students: StudentsService,
    private mail: MailService, private pdf: PdfService,
  ) {}
  private get db() { return this.prisma.db; }

  async balanceFor(u: AuthUser, studentId: string, year?: string) {
    const s = await this.students.getVisible(u, studentId);
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    const y = year ?? school.currentYear;
    const [fees, paid] = await Promise.all([
      s.class ? this.db.feeSchedule.aggregate({ _sum: { amount: true }, where: { schoolYear: y, level: s.class.level } }) : null,
      this.db.payment.aggregate({ _sum: { amount: true }, where: { studentId: s.id, schoolYear: y, deletedAt: null } }),
    ]);
    const due = Number(fees?._sum.amount ?? 0);
    const p = Number(paid._sum.amount ?? 0);
    return { schoolYear: y, due, paid: p, remaining: Math.round((due - p) * 100) / 100 };
  }

  list(u: AuthUser, studentId?: string) {
    return this.db.payment.findMany({
      where: { deletedAt: null, student: this.students.visibleWhere(u), ...(studentId ? { studentId } : {}) },
      include: { student: { select: { firstName: true, lastName: true, matricule: true } } },
      orderBy: { paidAt: 'desc' },
      take: 500,
    });
  }

  /** Numéro de reçu séquentiel par école et par année (unique grâce à @@unique, avec nouvel essai en cas de course). */
  private async createWithReceipt(
    data: Omit<Prisma.PaymentUncheckedCreateInput, 'receiptNumber' | 'schoolYear'>, year: string, attempt = 0,
  ): Promise<Payment> {
    const n = await this.db.payment.count({ where: { schoolYear: year } });
    try {
      return await this.db.payment.create({
        data: { ...data, schoolYear: year, receiptNumber: `R${year.slice(0, 4)}-${String(n + 1 + attempt).padStart(5, '0')}` },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && attempt < 5)
        return this.createWithReceipt(data, year, attempt + 1);
      throw e;
    }
  }

  async create(u: AuthUser, dto: CreatePaymentDto) {
    const student = await this.students.getVisible(u, dto.studentId);
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    const payment = await this.createWithReceipt(
      { schoolId: u.schoolId!, studentId: student.id, amount: dto.amount, method: dto.method, note: dto.note, createdById: u.sub },
      school.currentYear,
    );
    const balance = await this.balanceFor(u, student.id, school.currentYear);
    await this.audit.log(u, 'CREATE', 'Payment', payment.id, null, payment);

    // Notification automatique au(x) parent(s) : messagerie interne + email + journalisation
    const parents = student.parents.map((x) => x.parent);
    if (parents.length) {
      const subject = `Paiement enregistré - reçu ${payment.receiptNumber}`;
      const body = [
        'Bonjour,',
        `Un paiement de ${dto.amount} DT a été enregistré pour ${student.firstName} ${student.lastName}.`,
        `Date : ${fmt(payment.paidAt)} - Mode : ${METHOD_LABEL[dto.method]}`,
        `Nouveau solde restant : ${balance.remaining} DT`,
        `Reçu n° ${payment.receiptNumber} : ${process.env.FRONTEND_URL ?? ''}/receipts/${payment.id}`,
      ].join('\n');
      await this.db.message.create({
        data: {
          schoolId: u.schoolId!, senderId: u.sub, subject, body, isDraft: false, sentAt: new Date(),
          recipients: { create: parents.map((p) => ({ userId: p.id, schoolId: u.schoolId! })) },
        },
      });
      const results = await Promise.all(parents.map(async (p) => ({ to: p.email, status: await this.mail.send(p.email, subject, body) })));
      await this.audit.log(u, 'PAYMENT_NOTIFICATION', 'Payment', payment.id, null, { sentAt: new Date(), results });
    }
    return { payment, balance };
  }

  private async one(id: string) {
    const p = await this.db.payment.findFirst({ where: { id, deletedAt: null } });
    if (!p) throw new NotFoundException('Paiement introuvable');
    return p;
  }

  async update(u: AuthUser, id: string, dto: UpdatePaymentDto) {
    const before = await this.one(id);
    const after = await this.db.payment.update({ where: { id }, data: dto });
    await this.audit.log(u, 'UPDATE', 'Payment', id, before, after);
    return after;
  }

  async remove(u: AuthUser, id: string) {
    const before = await this.one(id);
    await this.db.payment.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(u, 'SOFT_DELETE', 'Payment', id, before, null);
    return { deleted: true };
  }

  async receiptPdf(u: AuthUser, id: string) {
    const p = await this.db.payment.findFirst({
      where: { id, deletedAt: null, student: this.students.visibleWhere(u) },
      include: { student: { include: { class: true } } },
    });
    if (!p) throw new NotFoundException('Reçu introuvable');
    const [school, balance] = await Promise.all([
      this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } }),
      this.balanceFor(u, p.studentId, p.schoolYear),
    ]);
    const buf = await this.pdf.render((doc) => {
      doc.fontSize(18).text(school.name, { align: 'center' });
      doc.moveDown(0.5).fontSize(14).text(`REÇU DE PAIEMENT N° ${p.receiptNumber}`, { align: 'center' });
      doc.moveDown().fontSize(12)
        .text(`Date : ${fmt(p.paidAt)}`)
        .text(`Élève : ${p.student.lastName} ${p.student.firstName} (${p.student.matricule})`)
        .text(`Classe : ${p.student.class ? `${p.student.class.level} ${p.student.class.section}` : '-'}`)
        .text(`Année scolaire : ${p.schoolYear}`)
        .moveDown()
        .text(`Montant payé : ${Number(p.amount).toFixed(2)} DT`)
        .text(`Mode de paiement : ${METHOD_LABEL[p.method]}`)
        .text(`Solde restant : ${balance.remaining.toFixed(2)} DT`);
    });
    return { buf, receiptNumber: p.receiptNumber };
  }

  // ---- Grille tarifaire
  fees(year?: string) { return this.db.feeSchedule.findMany({ where: year ? { schoolYear: year } : {}, orderBy: [{ schoolYear: 'desc' }, { level: 'asc' }] }); }
  async createFee(u: AuthUser, dto: FeeDto) {
    const f = await this.db.feeSchedule.create({ data: { ...dto, schoolId: u.schoolId! } });
    await this.audit.log(u, 'CREATE', 'FeeSchedule', f.id, null, f);
    return f;
  }
  async updateFee(u: AuthUser, id: string, dto: UpdateFeeDto) {
    const before = await this.db.feeSchedule.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Tarif introuvable');
    const after = await this.db.feeSchedule.update({ where: { id }, data: dto });
    await this.audit.log(u, 'UPDATE', 'FeeSchedule', id, before, after);
    return after;
  }
  async removeFee(u: AuthUser, id: string) {
    await this.db.feeSchedule.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'FeeSchedule', id);
    return { deleted: true };
  }
}
