import {
  BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException,
  Param, ParseUUIDPipe, Patch, Query,
} from '@nestjs/common';
import { EvalKind, Prisma, Role } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Matches, Max, Min, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';

const r2 = (n: number) => Math.round(n * 100) / 100;

class UpdateSchoolSettingsDto {
  @IsOptional() @Matches(/^\d{4}-\d{4}$/, { message: 'Format attendu : 2026-2027' }) currentYear?: string;
  @IsOptional() @IsString() @MinLength(2) name?: string;
}

class UpdateEvalDto {
  @IsOptional() @IsString() @IsNotEmpty() title?: string;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsInt() @Min(1) @Max(3) term?: number;
  @IsOptional() @IsNumber() @IsPositive() maxScore?: number;
  @IsOptional() @IsEnum(EvalKind) kind?: EvalKind;
}

/** Paramètres de l'école de l'utilisateur connecté (l'école vient du jeton, jamais de l'URL). */
@Controller('school')
export class SchoolSettingsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private id(u: AuthUser): string {
    if (!u.schoolId) throw new ForbiddenException('Aucune école associée à ce compte');
    return u.schoolId;
  }

  @Get()
  get(@CurrentUser() u: AuthUser) {
    return this.prisma.db.school.findUniqueOrThrow({
      where: { id: this.id(u) },
      select: { id: true, name: true, currentYear: true },
    });
  }

  @Roles(Role.ADMIN) @Patch()
  async update(@CurrentUser() u: AuthUser, @Body() dto: UpdateSchoolSettingsDto) {
    const id = this.id(u);
    const before = await this.prisma.db.school.findUniqueOrThrow({ where: { id }, select: { name: true, currentYear: true } });
    const after = await this.prisma.db.school.update({ where: { id }, data: dto, select: { id: true, name: true, currentYear: true } });
    await this.audit.log(u, 'UPDATE', 'School', id, before, after);
    return after;
  }

  /** Soldes de tous les élèves : dû (grille du niveau) - payé. */
  @Roles(Role.ADMIN, Role.ACCOUNTANT) @Get('balances')
  async balances(@CurrentUser() u: AuthUser, @Query('year') year?: string) {
    const db = this.prisma.db;
    const school = await db.school.findUniqueOrThrow({ where: { id: this.id(u) } });
    const y = year ?? school.currentYear;
    const [students, fees, pays] = await Promise.all([
      db.student.findMany({
        where: { deletedAt: null },
        select: { id: true, firstName: true, lastName: true, matricule: true, class: { select: { level: true, section: true } } },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        take: 2000,
      }),
      db.feeSchedule.findMany({ where: { schoolYear: y }, select: { level: true, amount: true } }),
      db.payment.findMany({ where: { schoolYear: y, deletedAt: null }, select: { studentId: true, amount: true } }),
    ]);
    const feeByLevel = new Map<string, number>();
    for (const f of fees) feeByLevel.set(f.level, (feeByLevel.get(f.level) ?? 0) + Number(f.amount));
    const paidBy = new Map<string, number>();
    for (const p of pays) paidBy.set(p.studentId, (paidBy.get(p.studentId) ?? 0) + Number(p.amount));
    return {
      year: y,
      rows: students.map((s) => {
        const due = s.class ? feeByLevel.get(s.class.level) ?? 0 : 0;
        const paid = paidBy.get(s.id) ?? 0;
        return {
          studentId: s.id, firstName: s.firstName, lastName: s.lastName, matricule: s.matricule,
          className: s.class ? `${s.class.level} ${s.class.section}` : null,
          due: r2(due), paid: r2(paid), remaining: r2(due - paid),
        };
      }),
    };
  }
}

/** Destinataires autorisés (mêmes règles que MessagesService.canMessage). */
@Controller('directory')
export class DirectoryController {
  constructor(private prisma: PrismaService) {}

  @Get('recipients')
  recipients(@CurrentUser() u: AuthUser) {
    const base: Prisma.UserWhereInput = { isActive: true, id: { not: u.sub } };
    let where: Prisma.UserWhereInput;
    switch (u.role) {
      case 'ADMIN':
        where = base; break;
      case 'ACCOUNTANT':
        where = { ...base, role: { in: [Role.ADMIN, Role.PARENT] } }; break;
      case 'TEACHER':
        where = { ...base, OR: [
          { role: Role.ADMIN },
          { role: Role.PARENT, children: { some: { student: { deletedAt: null, class: { assignments: { some: { teacherId: u.sub } } } } } } },
        ] };
        break;
      case 'PARENT':
        where = { ...base, OR: [
          { role: Role.ADMIN },
          { role: Role.TEACHER, assignments: { some: { class: { students: { some: { deletedAt: null, parents: { some: { parentId: u.sub } } } } } } } },
        ] };
        break;
      default:
        where = { ...base, role: Role.ADMIN };
    }
    return this.prisma.db.user.findMany({
      where,
      select: { id: true, firstName: true, lastName: true, role: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 500,
    });
  }
}

/** Modification d'un contrôle (titre, date, trimestre, barème). */
@Controller('evaluations')
export class EvaluationsPatchController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Roles(Role.ADMIN, Role.TEACHER) @Patch(':id')
  async update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEvalDto) {
    const db = this.prisma.db;
    const before = await db.evaluation.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Évaluation introuvable');
    if (u.role === 'TEACHER') {
      const n = await db.teacherAssignment.count({ where: { teacherId: u.sub, classId: before.classId, subjectId: before.subjectId } });
      if (!n) throw new ForbiddenException("Vous n'enseignez pas cette matière dans cette classe");
    }
    if (dto.maxScore !== undefined && (await db.grade.count({ where: { evaluationId: id, score: { gt: dto.maxScore } } })))
      throw new BadRequestException('Certaines notes dépassent le nouveau barème');
    const after = await db.evaluation.update({
      where: { id },
      data: { ...dto, date: dto.date ? new Date(dto.date) : undefined },
    });
    await this.audit.log(u, 'UPDATE', 'Evaluation', id, before, after);
    return after;
  }
}
