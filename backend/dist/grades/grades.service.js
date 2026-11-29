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
exports.GradesService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../core/audit.service");
const pdf_service_1 = require("../core/pdf.service");
const prisma_service_1 = require("../core/prisma.service");
const students_service_1 = require("../students/students.service");
const round2 = (n) => Math.round(n * 100) / 100;
let GradesService = class GradesService {
    constructor(prisma, audit, students, pdf) {
        this.prisma = prisma;
        this.audit = audit;
        this.students = students;
        this.pdf = pdf;
    }
    get db() { return this.prisma.db; }
    async assertTeaches(u, classId, subjectId) {
        if (u.role === 'ADMIN')
            return;
        const n = await this.db.teacherAssignment.count({ where: { teacherId: u.sub, classId, subjectId } });
        if (!n)
            throw new common_1.ForbiddenException("Vous n'enseignez pas cette matière dans cette classe");
    }
    async getEval(u, id) {
        const e = await this.db.evaluation.findFirst({ where: { id } });
        if (!e)
            throw new common_1.NotFoundException('Évaluation introuvable');
        await this.assertTeaches(u, e.classId, e.subjectId);
        return e;
    }
    async createEval(u, dto) {
        const [c, s] = await Promise.all([
            this.db.schoolClass.findFirst({ where: { id: dto.classId } }),
            this.db.subject.findFirst({ where: { id: dto.subjectId } }),
        ]);
        if (!c || !s)
            throw new common_1.BadRequestException('Classe ou matière invalide');
        await this.assertTeaches(u, dto.classId, dto.subjectId);
        const e = await this.db.evaluation.create({ data: { ...dto, date: new Date(dto.date), schoolId: u.schoolId } });
        await this.audit.log(u, 'CREATE', 'Evaluation', e.id, null, e);
        return e;
    }
    listEval(u, q) {
        return this.db.evaluation.findMany({
            where: {
                ...(q.classId ? { classId: q.classId } : {}),
                ...(q.term ? { term: q.term } : {}),
                ...(u.role === 'TEACHER' ? { class: { assignments: { some: { teacherId: u.sub } } } } : {}),
            },
            include: { subject: true, class: true },
            orderBy: { date: 'desc' },
        });
    }
    async gradesOf(u, id) {
        const e = await this.getEval(u, id);
        const [students, grades] = await Promise.all([
            this.db.student.findMany({ where: { classId: e.classId, deletedAt: null }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] }),
            this.db.grade.findMany({ where: { evaluationId: id } }),
        ]);
        const byStudent = new Map(grades.map((g) => [g.studentId, g]));
        return {
            evaluation: e,
            rows: students.map((s) => ({
                studentId: s.id, firstName: s.firstName, lastName: s.lastName, matricule: s.matricule,
                score: byStudent.get(s.id)?.score ?? null, comment: byStudent.get(s.id)?.comment ?? null,
            })),
        };
    }
    async saveGrades(u, id, dto) {
        const e = await this.getEval(u, id);
        const ids = dto.grades.map((g) => g.studentId);
        const n = await this.db.student.count({ where: { id: { in: ids }, classId: e.classId, deletedAt: null } });
        if (n !== new Set(ids).size)
            throw new common_1.BadRequestException("Un élève n'appartient pas à cette classe");
        if (dto.grades.some((g) => g.score > e.maxScore))
            throw new common_1.BadRequestException(`Note supérieure à ${e.maxScore}`);
        const before = await this.db.grade.findMany({ where: { evaluationId: id, studentId: { in: ids } } });
        await this.db.$transaction(dto.grades.map((g) => this.db.grade.upsert({
            where: { evaluationId_studentId: { evaluationId: id, studentId: g.studentId } },
            update: { score: g.score, comment: g.comment },
            create: { schoolId: u.schoolId, evaluationId: id, studentId: g.studentId, score: g.score, comment: g.comment },
        })));
        await this.audit.log(u, 'UPSERT_GRADES', 'Evaluation', id, before, dto.grades);
        return { saved: dto.grades.length };
    }
    async removeEval(u, id) {
        const before = await this.getEval(u, id);
        await this.db.evaluation.delete({ where: { id } });
        await this.audit.log(u, 'DELETE', 'Evaluation', id, before, null);
        return { deleted: true };
    }
    async bulletin(u, studentId, term, year) {
        const student = await this.students.getVisible(u, studentId);
        const grades = await this.db.grade.findMany({
            where: { studentId, evaluation: { term, schoolYear: year } },
            include: { evaluation: { include: { subject: true } } },
        });
        const bySubject = new Map();
        for (const g of grades) {
            const s = g.evaluation.subject;
            const e = bySubject.get(s.id) ?? { subject: s.name, coef: s.coefficient, vals: [] };
            e.vals.push((g.score / g.evaluation.maxScore) * 20);
            bySubject.set(s.id, e);
        }
        const rows = [...bySubject.values()].map((r) => ({
            subject: r.subject, coefficient: r.coef,
            average: round2(r.vals.reduce((a, b) => a + b, 0) / r.vals.length),
        }));
        const totalCoef = rows.reduce((a, r) => a + r.coefficient, 0);
        const generalAverage = totalCoef ? round2(rows.reduce((a, r) => a + r.average * r.coefficient, 0) / totalCoef) : null;
        return {
            student: { id: student.id, matricule: student.matricule, firstName: student.firstName, lastName: student.lastName, className: student.class ? `${student.class.level} ${student.class.section}` : null },
            term, year, rows, generalAverage,
        };
    }
    async bulletinPdf(u, studentId, term, year) {
        const b = await this.bulletin(u, studentId, term, year);
        const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId } });
        return this.pdf.render((doc) => {
            doc.fontSize(18).text(school.name, { align: 'center' });
            doc.moveDown(0.5).fontSize(14).text(`Bulletin - Trimestre ${b.term} - ${b.year}`, { align: 'center' });
            doc.moveDown().fontSize(11)
                .text(`Élève : ${b.student.lastName} ${b.student.firstName} (${b.student.matricule})`)
                .text(`Classe : ${b.student.className ?? '-'}`);
            doc.moveDown();
            let y = doc.y;
            const row = (a, c, d, bold = false) => {
                doc.font(bold ? 'Helvetica-Bold' : 'Helvetica')
                    .text(a, 50, y, { width: 270 }).text(c, 330, y, { width: 70 }).text(d, 420, y, { width: 100 });
                y += 20;
            };
            row('Matière', 'Coef.', 'Moyenne /20', true);
            b.rows.forEach((r) => row(r.subject, String(r.coefficient), r.average.toFixed(2)));
            y += 10;
            row('Moyenne générale', '', b.generalAverage?.toFixed(2) ?? '-', true);
        });
    }
};
exports.GradesService = GradesService;
exports.GradesService = GradesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, audit_service_1.AuditService,
        students_service_1.StudentsService, pdf_service_1.PdfService])
], GradesService);
//# sourceMappingURL=grades.service.js.map