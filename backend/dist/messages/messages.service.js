"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessagesService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../core/audit.service");
const prisma_service_1 = require("../core/prisma.service");
const PERSON = { select: { id: true, firstName: true, lastName: true, role: true } };
let MessagesService = class MessagesService {
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    get db() { return this.prisma.db; }
    async canMessage(s, rid) {
        if (rid === s.sub)
            return false;
        const r = await this.db.user.findFirst({ where: { id: rid, isActive: true }, select: { role: true } });
        if (!r)
            return false;
        if (s.role === 'ADMIN' || r.role === 'ADMIN')
            return true;
        if (s.role === 'ACCOUNTANT')
            return r.role === 'PARENT';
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
    async assertRecipients(u, ids) {
        for (const id of new Set(ids))
            if (!(await this.canMessage(u, id)))
                throw new common_1.ForbiddenException('Destinataire non autorisé pour votre rôle');
    }
    async create(u, dto) {
        await this.assertRecipients(u, dto.recipientIds);
        const m = await this.db.message.create({
            data: {
                schoolId: u.schoolId, senderId: u.sub, subject: dto.subject, body: dto.body,
                isDraft: !!dto.draft, sentAt: dto.draft ? null : new Date(),
                recipients: { create: [...new Set(dto.recipientIds)].map((userId) => ({ userId, schoolId: u.schoolId })) },
            },
        });
        await this.audit.log(u, dto.draft ? 'DRAFT_CREATE' : 'MESSAGE_SEND', 'Message', m.id);
        return m;
    }
    inbox(u) {
        return this.db.messageRecipient.findMany({
            where: { userId: u.sub, hiddenAt: null, message: { isDraft: false } },
            include: { message: { include: { sender: PERSON } } },
            orderBy: { message: { sentAt: 'desc' } },
            take: 200,
        });
    }
    sent(u) {
        return this.db.message.findMany({
            where: { senderId: u.sub, isDraft: false },
            include: { recipients: { include: { user: PERSON } } },
            orderBy: { sentAt: 'desc' }, take: 200,
        });
    }
    drafts(u) {
        return this.db.message.findMany({
            where: { senderId: u.sub, isDraft: true },
            include: { recipients: { include: { user: PERSON } } },
            orderBy: { createdAt: 'desc' },
        });
    }
    async findOne(u, id) {
        const m = await this.db.message.findFirst({
            where: { id, OR: [{ senderId: u.sub }, { isDraft: false, recipients: { some: { userId: u.sub } } }] },
            include: { sender: PERSON, recipients: { include: { user: PERSON } } },
        });
        if (!m)
            throw new common_1.NotFoundException('Message introuvable');
        if (m.senderId !== u.sub)
            await this.db.messageRecipient.updateMany({ where: { messageId: id, userId: u.sub, readAt: null }, data: { readAt: new Date() } });
        await this.audit.log(u, 'MESSAGE_READ', 'Message', id);
        return m;
    }
    async ownDraft(u, id) {
        const m = await this.db.message.findFirst({ where: { id, senderId: u.sub } });
        if (!m)
            throw new common_1.NotFoundException('Message introuvable');
        if (!m.isDraft)
            throw new common_1.ConflictException('Message déjà envoyé : il est immuable');
        return m;
    }
    async updateDraft(u, id, dto) {
        await this.ownDraft(u, id);
        await this.assertRecipients(u, dto.recipientIds);
        await this.db.$transaction(async (tx) => {
            await tx.message.update({ where: { id }, data: { subject: dto.subject, body: dto.body } });
            await tx.messageRecipient.deleteMany({ where: { messageId: id } });
            await tx.messageRecipient.createMany({ data: [...new Set(dto.recipientIds)].map((userId) => ({ messageId: id, userId, schoolId: u.schoolId })) });
        });
        return this.findOne(u, id);
    }
    async sendDraft(u, id) {
        const d = await this.ownDraft(u, id);
        const rec = await this.db.messageRecipient.findMany({ where: { messageId: id } });
        await this.assertRecipients(u, rec.map((r) => r.userId));
        const m = await this.db.message.update({ where: { id: d.id }, data: { isDraft: false, sentAt: new Date() } });
        await this.audit.log(u, 'MESSAGE_SEND', 'Message', id);
        return m;
    }
    async removeDraft(u, id) {
        await this.ownDraft(u, id);
        await this.db.message.delete({ where: { id } });
        return { deleted: true };
    }
    async hide(u, id) {
        const r = await this.db.messageRecipient.updateMany({ where: { messageId: id, userId: u.sub }, data: { hiddenAt: new Date() } });
        if (!r.count)
            throw new common_1.NotFoundException('Message introuvable');
        return { hidden: true };
    }
};
exports.MessagesService = MessagesService;
exports.MessagesService = MessagesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, audit_service_1.AuditService])
], MessagesService);
//# sourceMappingURL=messages.service.js.map