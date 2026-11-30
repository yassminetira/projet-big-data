import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { CreateStudentDto, ListStudentsQuery, UpdateStudentDto } from './students.controller';

@Injectable()
export class StudentsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private get db() { return this.prisma.db; }

  /** Qui voit quels élèves (en plus du filtre école). */
  visibleWhere(u: AuthUser): Prisma.StudentWhereInput {
    const base: Prisma.StudentWhereInput = { deletedAt: null };
    switch (u.role) {
      case 'TEACHER': return { ...base, class: { assignments: { some: { teacherId: u.sub } } } };
      case 'PARENT': return { ...base, parents: { some: { parentId: u.sub } } };
      case 'STUDENT': return { ...base, userId: u.sub };
      default: return base;
    }
  }

  async getVisible(u: AuthUser, id: string) {
    const s = await this.db.student.findFirst({
      where: { id, ...this.visibleWhere(u) },
      include: {
        class: true,
        parents: { include: { parent: { select: { id: true, firstName: true, lastName: true, email: true } } } },
      },
    });
    if (!s) throw new NotFoundException('Élève introuvable');
    return s;
  }

  findAll(u: AuthUser, q: ListStudentsQuery) {
    const search = q.search?.trim();
    return this.db.student.findMany({
      where: {
        ...this.visibleWhere(u),
        ...(q.classId ? { classId: q.classId } : {}),
        ...(search
          ? { OR: [
              { firstName: { contains: search, mode: 'insensitive' as const } },
              { lastName: { contains: search, mode: 'insensitive' as const } },
              { matricule: { contains: search, mode: 'insensitive' as const } },
            ] }
          : {}),
      },
      include: { class: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 500,
    });
  }

  private async checkClass(classId?: string) {
    if (!classId) return;
    const c = await this.db.schoolClass.findFirst({
      where: { id: classId },
      include: { _count: { select: { students: { where: { deletedAt: null } } } } },
    });
    if (!c) throw new BadRequestException('Classe invalide');
    if (c._count.students >= c.capacity) throw new ConflictException('Classe pleine');
  }

  private async checkParents(ids?: string[]) {
    if (!ids?.length) return;
    const n = await this.db.user.count({ where: { id: { in: ids }, role: 'PARENT', isActive: true } });
    if (n !== new Set(ids).size) throw new BadRequestException('Parent invalide');
  }

  async create(u: AuthUser, dto: CreateStudentDto) {
    await this.checkClass(dto.classId);
    await this.checkParents(dto.parentIds);
    const { parentIds, birthDate, ...rest } = dto;
    const s = await this.db.student.create({
      data: {
        ...rest,
        birthDate: new Date(birthDate),
        schoolId: u.schoolId!,
        parents: parentIds?.length ? { create: parentIds.map((parentId) => ({ parentId, schoolId: u.schoolId! })) } : undefined,
      },
    });
    await this.audit.log(u, 'CREATE', 'Student', s.id, null, s);
    return s;
  }

  async update(u: AuthUser, id: string, dto: UpdateStudentDto) {
    const before = await this.getVisible(u, id);
    if (dto.classId && dto.classId !== before.classId) await this.checkClass(dto.classId);
    await this.checkParents(dto.parentIds);
    const { parentIds, birthDate, ...rest } = dto;
    const after = await this.db.$transaction(async (tx) => {
      const s = await tx.student.update({
        where: { id },
        data: { ...rest, ...(birthDate ? { birthDate: new Date(birthDate) } : {}) },
      });
      if (parentIds) {
        await tx.parentStudent.deleteMany({ where: { studentId: id } });
        await tx.parentStudent.createMany({ data: parentIds.map((parentId) => ({ parentId, studentId: id, schoolId: u.schoolId! })) });
      }
      return s;
    });
    await this.audit.log(u, 'UPDATE', 'Student', id, before, after);
    return after;
  }

  /** Suppression logique : l'historique (notes, paiements) est conservé. */
  async remove(u: AuthUser, id: string) {
    const before = await this.getVisible(u, id);
    await this.db.student.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(u, 'SOFT_DELETE', 'Student', id, before, null);
    return { deleted: true };
  }
}
