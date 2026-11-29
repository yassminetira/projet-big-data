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
exports.StudentsService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../core/audit.service");
const prisma_service_1 = require("../core/prisma.service");
let StudentsService = class StudentsService {
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    get db() { return this.prisma.db; }
    visibleWhere(u) {
        const base = { deletedAt: null };
        switch (u.role) {
            case 'TEACHER': return { ...base, class: { assignments: { some: { teacherId: u.sub } } } };
            case 'PARENT': return { ...base, parents: { some: { parentId: u.sub } } };
            case 'STUDENT': return { ...base, userId: u.sub };
            default: return base;
        }
    }
    async getVisible(u, id) {
        const s = await this.db.student.findFirst({
            where: { id, ...this.visibleWhere(u) },
            include: {
                class: true,
                parents: { include: { parent: { select: { id: true, firstName: true, lastName: true, email: true } } } },
            },
        });
        if (!s)
            throw new common_1.NotFoundException('Élève introuvable');
        return s;
    }
    findAll(u, q) {
        const search = q.search?.trim();
        return this.db.student.findMany({
            where: {
                ...this.visibleWhere(u),
                ...(q.classId ? { classId: q.classId } : {}),
                ...(search
                    ? { OR: [
                            { firstName: { contains: search, mode: 'insensitive' } },
                            { lastName: { contains: search, mode: 'insensitive' } },
                            { matricule: { contains: search, mode: 'insensitive' } },
                        ] }
                    : {}),
            },
            include: { class: true },
            orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
            take: 500,
        });
    }
    async checkClass(classId) {
        if (!classId)
            return;
        const c = await this.db.schoolClass.findFirst({
            where: { id: classId },
            include: { _count: { select: { students: { where: { deletedAt: null } } } } },
        });
        if (!c)
            throw new common_1.BadRequestException('Classe invalide');
        if (c._count.students >= c.capacity)
            throw new common_1.ConflictException('Classe pleine');
    }
    async checkParents(ids) {
        if (!ids?.length)
            return;
        const n = await this.db.user.count({ where: { id: { in: ids }, role: 'PARENT', isActive: true } });
        if (n !== new Set(ids).size)
            throw new common_1.BadRequestException('Parent invalide');
    }
    async create(u, dto) {
        await this.checkClass(dto.classId);
        await this.checkParents(dto.parentIds);
        const { parentIds, birthDate, ...rest } = dto;
        const s = await this.db.student.create({
            data: {
                ...rest,
                birthDate: new Date(birthDate),
                schoolId: u.schoolId,
                parents: parentIds?.length ? { create: parentIds.map((parentId) => ({ parentId, schoolId: u.schoolId })) } : undefined,
            },
        });
        await this.audit.log(u, 'CREATE', 'Student', s.id, null, s);
        return s;
    }
    async update(u, id, dto) {
        const before = await this.getVisible(u, id);
        if (dto.classId && dto.classId !== before.classId)
            await this.checkClass(dto.classId);
        await this.checkParents(dto.parentIds);
        const { parentIds, birthDate, ...rest } = dto;
        const after = await this.db.$transaction(async (tx) => {
            const s = await tx.student.update({
                where: { id },
                data: { ...rest, ...(birthDate ? { birthDate: new Date(birthDate) } : {}) },
            });
            if (parentIds) {
                await tx.parentStudent.deleteMany({ where: { studentId: id } });
                await tx.parentStudent.createMany({ data: parentIds.map((parentId) => ({ parentId, studentId: id, schoolId: u.schoolId })) });
            }
            return s;
        });
        await this.audit.log(u, 'UPDATE', 'Student', id, before, after);
        return after;
    }
    async remove(u, id) {
        const before = await this.getVisible(u, id);
        await this.db.student.update({ where: { id }, data: { deletedAt: new Date() } });
        await this.audit.log(u, 'SOFT_DELETE', 'Student', id, before, null);
        return { deleted: true };
    }
};
exports.StudentsService = StudentsService;
exports.StudentsService = StudentsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, audit_service_1.AuditService])
], StudentsService);
//# sourceMappingURL=students.service.js.map