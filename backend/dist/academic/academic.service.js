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
exports.AcademicService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../core/audit.service");
const prisma_service_1 = require("../core/prisma.service");
let AcademicService = class AcademicService {
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    get db() { return this.prisma.db; }
    async assertTeacher(id) {
        if (id && !(await this.db.user.count({ where: { id, role: 'TEACHER', isActive: true } })))
            throw new common_1.BadRequestException('Enseignant invalide');
    }
    async oneClass(id) {
        const c = await this.db.schoolClass.findFirst({ where: { id } });
        if (!c)
            throw new common_1.NotFoundException('Classe introuvable');
        return c;
    }
    async oneSubject(id) {
        const s = await this.db.subject.findFirst({ where: { id } });
        if (!s)
            throw new common_1.NotFoundException('Matière introuvable');
        return s;
    }
    classes(u) {
        return this.db.schoolClass.findMany({
            where: u.role === 'TEACHER' ? { assignments: { some: { teacherId: u.sub } } } : {},
            include: { _count: { select: { students: { where: { deletedAt: null } } } } },
            orderBy: [{ schoolYear: 'desc' }, { level: 'asc' }, { section: 'asc' }],
        });
    }
    async createClass(u, dto) {
        await this.assertTeacher(dto.titularId);
        const c = await this.db.schoolClass.create({ data: { ...dto, schoolId: u.schoolId } });
        await this.audit.log(u, 'CREATE', 'SchoolClass', c.id, null, c);
        return c;
    }
    async updateClass(u, id, dto) {
        const before = await this.oneClass(id);
        await this.assertTeacher(dto.titularId);
        const after = await this.db.schoolClass.update({ where: { id }, data: dto });
        await this.audit.log(u, 'UPDATE', 'SchoolClass', id, before, after);
        return after;
    }
    async removeClass(u, id) {
        const before = await this.oneClass(id);
        const n = await this.db.student.count({ where: { classId: id, deletedAt: null } });
        if (n)
            throw new common_1.ConflictException(`Classe non vide (${n} élève(s)) : réaffectez-les d'abord`);
        await this.db.schoolClass.delete({ where: { id } });
        await this.audit.log(u, 'DELETE', 'SchoolClass', id, before, null);
        return { deleted: true };
    }
    subjects() { return this.db.subject.findMany({ orderBy: [{ level: 'asc' }, { name: 'asc' }] }); }
    async createSubject(u, dto) {
        const s = await this.db.subject.create({ data: { ...dto, schoolId: u.schoolId } });
        await this.audit.log(u, 'CREATE', 'Subject', s.id, null, s);
        return s;
    }
    async updateSubject(u, id, dto) {
        const before = await this.oneSubject(id);
        const after = await this.db.subject.update({ where: { id }, data: dto });
        await this.audit.log(u, 'UPDATE', 'Subject', id, before, after);
        return after;
    }
    async removeSubject(u, id) {
        const before = await this.oneSubject(id);
        if (await this.db.evaluation.count({ where: { subjectId: id } }))
            throw new common_1.ConflictException('Matière utilisée par des évaluations : suppression impossible');
        await this.db.subject.delete({ where: { id } });
        await this.audit.log(u, 'DELETE', 'Subject', id, before, null);
        return { deleted: true };
    }
    assignments(classId) {
        return this.db.teacherAssignment.findMany({
            where: { classId },
            include: { teacher: { select: { id: true, firstName: true, lastName: true } }, subject: true },
        });
    }
    async assign(u, classId, dto) {
        await this.oneClass(classId);
        await this.oneSubject(dto.subjectId);
        await this.assertTeacher(dto.teacherId);
        const a = await this.db.teacherAssignment.create({
            data: { schoolId: u.schoolId, classId, teacherId: dto.teacherId, subjectId: dto.subjectId },
        });
        await this.audit.log(u, 'CREATE', 'TeacherAssignment', a.id, null, a);
        return a;
    }
    async removeAssignment(u, id) {
        await this.db.teacherAssignment.delete({ where: { id } });
        await this.audit.log(u, 'DELETE', 'TeacherAssignment', id);
        return { deleted: true };
    }
};
exports.AcademicService = AcademicService;
exports.AcademicService = AcademicService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, audit_service_1.AuditService])
], AcademicService);
//# sourceMappingURL=academic.service.js.map