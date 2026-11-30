import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { AssignDto, ClassDto, SubjectDto, UpdateClassDto, UpdateSubjectDto } from './academic.controller';

@Injectable()
export class AcademicService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private get db() { return this.prisma.db; }

  private async assertTeacher(id?: string) {
    if (id && !(await this.db.user.count({ where: { id, role: 'TEACHER', isActive: true } })))
      throw new BadRequestException('Enseignant invalide');
  }
  private async oneClass(id: string) {
    const c = await this.db.schoolClass.findFirst({ where: { id } });
    if (!c) throw new NotFoundException('Classe introuvable');
    return c;
  }
  private async oneSubject(id: string) {
    const s = await this.db.subject.findFirst({ where: { id } });
    if (!s) throw new NotFoundException('Matière introuvable');
    return s;
  }

  // ---- Classes
  classes(u: AuthUser) {
    return this.db.schoolClass.findMany({
      where: u.role === 'TEACHER' ? { assignments: { some: { teacherId: u.sub } } } : {},
      include: { _count: { select: { students: { where: { deletedAt: null } } } } },
      orderBy: [{ schoolYear: 'desc' }, { level: 'asc' }, { section: 'asc' }],
    });
  }
  async createClass(u: AuthUser, dto: ClassDto) {
    await this.assertTeacher(dto.titularId);
    const c = await this.db.schoolClass.create({ data: { ...dto, schoolId: u.schoolId! } });
    await this.audit.log(u, 'CREATE', 'SchoolClass', c.id, null, c);
    return c;
  }
  async updateClass(u: AuthUser, id: string, dto: UpdateClassDto) {
    const before = await this.oneClass(id);
    await this.assertTeacher(dto.titularId);
    const after = await this.db.schoolClass.update({ where: { id }, data: dto });
    await this.audit.log(u, 'UPDATE', 'SchoolClass', id, before, after);
    return after;
  }
  async removeClass(u: AuthUser, id: string) {
    const before = await this.oneClass(id);
    const n = await this.db.student.count({ where: { classId: id, deletedAt: null } });
    if (n) throw new ConflictException(`Classe non vide (${n} élève(s)) : réaffectez-les d'abord`);
    await this.db.schoolClass.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'SchoolClass', id, before, null);
    return { deleted: true };
  }

  // ---- Matières
  subjects() { return this.db.subject.findMany({ orderBy: [{ level: 'asc' }, { name: 'asc' }] }); }
  async createSubject(u: AuthUser, dto: SubjectDto) {
    const s = await this.db.subject.create({ data: { ...dto, schoolId: u.schoolId! } });
    await this.audit.log(u, 'CREATE', 'Subject', s.id, null, s);
    return s;
  }
  async updateSubject(u: AuthUser, id: string, dto: UpdateSubjectDto) {
    const before = await this.oneSubject(id);
    const after = await this.db.subject.update({ where: { id }, data: dto });
    await this.audit.log(u, 'UPDATE', 'Subject', id, before, after);
    return after;
  }
  async removeSubject(u: AuthUser, id: string) {
    const before = await this.oneSubject(id);
    if (await this.db.evaluation.count({ where: { subjectId: id } }))
      throw new ConflictException('Matière utilisée par des évaluations : suppression impossible');
    await this.db.subject.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'Subject', id, before, null);
    return { deleted: true };
  }

  // ---- Affectations enseignant / matière / classe
  assignments(classId: string) {
    return this.db.teacherAssignment.findMany({
      where: { classId },
      include: { teacher: { select: { id: true, firstName: true, lastName: true } }, subject: true },
    });
  }
  async assign(u: AuthUser, classId: string, dto: AssignDto) {
    await this.oneClass(classId);
    await this.oneSubject(dto.subjectId);
    await this.assertTeacher(dto.teacherId);
    const a = await this.db.teacherAssignment.create({
      data: { schoolId: u.schoolId!, classId, teacherId: dto.teacherId, subjectId: dto.subjectId },
    });
    await this.audit.log(u, 'CREATE', 'TeacherAssignment', a.id, null, a);
    return a;
  }
  async removeAssignment(u: AuthUser, id: string) {
    await this.db.teacherAssignment.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'TeacherAssignment', id);
    return { deleted: true };
  }
}
