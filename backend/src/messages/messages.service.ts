import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { SaveMessageDto } from './messages.controller';

const PERSON = { select: { id: true, firstName: true, lastName: true, role: true } } as const;

@Injectable()
export class MessagesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private get db() { return this.prisma.db; }

  /** Règles RBAC : qui peut écrire à qui. */
  private async canMessage(s: AuthUser, rid: string): Promise<boolean> {
    if (rid === s.sub) return false;
    const r = await this.db.user.findFirst({ where: { id: rid, isActive: true }, select: { role: true } });
    if (!r) return false;
    if (s.role === 'ADMIN' || r.role === 'ADMIN') return true;
    if (s.role === 'ACCOUNTANT') return r.role === 'PARENT';
    if (s.role === 'TEACHER' && r.role === 'PARENT')
      return (await this.db.parentStudent.count({
        where: { parentId: rid, student: { deletedAt: null, class: { assignments: { some: { teacherId: s.sub } } } } },
      })) > 0;
    if (s.role === 'PARENT' && r.role === 'TEACHER')
      return (await this.db.teacherAssignment.count({
        where: { teacherId: rid, class: { students: { some: { deletedAt: null, parents: { some: { parentId: s.sub } } } } } },
      })) > 0;
    return false;
  }

  private async assertRecipients(u: AuthUser, ids: string[]) {
    for (const id of new Set(ids))
      if (!(await this.canMessage(u, id))) throw new ForbiddenException('Destinataire non autorisé pour votre rôle');
  }

  async create(u: AuthUser, dto: SaveMessageDto) {
    await this.assertRecipients(u, dto.recipientIds);
    const m = await this.db.message.create({
      data: {
        schoolId: u.schoolId!, senderId: u.sub, subject: dto.subject, body: dto.body,
        isDraft: !!dto.draft, sentAt: dto.draft ? null : new Date(),
        recipients: { create: [...new Set(dto.recipientIds)].map((userId) => ({ userId, schoolId: u.schoolId! })) },
      },
    });
    await this.audit.log(u, dto.draft ? 'DRAFT_CREATE' : 'MESSAGE_SEND', 'Message', m.id);
    return m;
  }

  inbox(u: AuthUser) {
    return this.db.messageRecipient.findMany({
      where: { userId: u.sub, hiddenAt: null, message: { isDraft: false } },
      include: { message: { include: { sender: PERSON } } },
      orderBy: { message: { sentAt: 'desc' } },
      take: 200,
    });
  }
  sent(u: AuthUser) {
    return this.db.message.findMany({
      where: { senderId: u.sub, isDraft: false },
      include: { recipients: { include: { user: PERSON } } },
      orderBy: { sentAt: 'desc' }, take: 200,
    });
  }
  drafts(u: AuthUser) {
    return this.db.message.findMany({
      where: { senderId: u.sub, isDraft: true },
      include: { recipients: { include: { user: PERSON } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(u: AuthUser, id: string) {
    const m = await this.db.message.findFirst({
      where: { id, OR: [{ senderId: u.sub }, { isDraft: false, recipients: { some: { userId: u.sub } } }] },
      include: { sender: PERSON, recipients: { include: { user: PERSON } } },
    });
    if (!m) throw new NotFoundException('Message introuvable');
    if (m.senderId !== u.sub) await this.db.messageRecipient.updateMany({ where: { messageId: id, userId: u.sub, readAt: null }, data: { readAt: new Date() } });
    await this.audit.log(u, 'MESSAGE_READ', 'Message', id);
    return m;
  }

  private async ownDraft(u: AuthUser, id: string) {
    const m = await this.db.message.findFirst({ where: { id, senderId: u.sub } });
    if (!m) throw new NotFoundException('Message introuvable');
    if (!m.isDraft) throw new ConflictException('Message déjà envoyé : il est immuable');
    return m;
  }

  async updateDraft(u: AuthUser, id: string, dto: SaveMessageDto) {
    await this.ownDraft(u, id);
    await this.assertRecipients(u, dto.recipientIds);
    await this.db.$transaction(async (tx) => {
      await tx.message.update({ where: { id }, data: { subject: dto.subject, body: dto.body } });
      await tx.messageRecipient.deleteMany({ where: { messageId: id } });
      await tx.messageRecipient.createMany({ data: [...new Set(dto.recipientIds)].map((userId) => ({ messageId: id, userId, schoolId: u.schoolId! })) });
    });
    return this.findOne(u, id);
  }

  async sendDraft(u: AuthUser, id: string) {
    const d = await this.ownDraft(u, id);
    const rec = await this.db.messageRecipient.findMany({ where: { messageId: id } });
    await this.assertRecipients(u, rec.map((r) => r.userId));
    const m = await this.db.message.update({ where: { id: d.id }, data: { isDraft: false, sentAt: new Date() } });
    await this.audit.log(u, 'MESSAGE_SEND', 'Message', id);
    return m;
  }

  async removeDraft(u: AuthUser, id: string) {
    await this.ownDraft(u, id);
    await this.db.message.delete({ where: { id } });
    return { deleted: true };
  }

  /** Le destinataire masque le message de sa boîte ; l'expéditeur et l'historique ne changent pas. */
  async hide(u: AuthUser, id: string) {
    const r = await this.db.messageRecipient.updateMany({ where: { messageId: id, userId: u.sub }, data: { hiddenAt: new Date() } });
    if (!r.count) throw new NotFoundException('Message introuvable');
    return { hidden: true };
  }
}
