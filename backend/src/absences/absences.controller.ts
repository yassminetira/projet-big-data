import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException,
  Param, ParseUUIDPipe, Patch, Post, Put, Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { AbsenceStatus, AttendanceKind, Prisma, Role } from '@prisma/client';
import { ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { NotificationsService } from '../notifications/notifications.controller';
import { StudentsService } from '../students/students.service';

const day = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);
const fr = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: 'UTC' });
const KIND: Record<string, string> = { ABSENT: 'Absence', LATE: 'Retard' };

class ListQuery {
  @IsOptional() @IsUUID() classId?: string;
  @IsOptional() @IsUUID() studentId?: string;
  @IsOptional() @IsEnum(AbsenceStatus) status?: AbsenceStatus;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
class RosterQuery {
  @IsUUID() classId: string;
  @IsDateString() date: string;
}
class RollItem {
  @IsUUID() studentId: string;
  @IsIn(['PRESENT', 'ABSENT', 'LATE']) mark: string;
}
class RollCallDto {
  @IsUUID() classId: string;
  @IsDateString() date: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => RollItem) entries: RollItem[];
}
class JustifyDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) reason: string;
}
class ReviewDto {
  @IsBoolean() approve: boolean;
  @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

@Injectable()
export class AbsencesService {
  constructor(private prisma: PrismaService, private audit: AuditService, private students: StudentsService, private notif: NotificationsService) {}
  private get db() { return this.prisma.db; }

  private async assertClass(u: AuthUser, classId: string) {
    const c = await this.db.schoolClass.findFirst({
      where: { id: classId, ...(u.role === 'TEACHER' ? { OR: [{ titularId: u.sub }, { assignments: { some: { teacherId: u.sub } } }] } : {}) },
    });
    if (!c) throw new NotFoundException('Classe introuvable');
  }

  list(u: AuthUser, q: ListQuery) {
    const studentWhere: Prisma.StudentWhereInput = { AND: [this.students.visibleWhere(u), q.classId ? { classId: q.classId } : {}] };
    return this.db.absence.findMany({
      where: {
        student: studentWhere,
        ...(q.studentId ? { studentId: q.studentId } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {}),
      },
      include: { student: { select: { id: true, firstName: true, lastName: true, matricule: true, class: { select: { level: true, section: true } } } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    });
  }

  async roster(u: AuthUser, q: RosterQuery) {
    await this.assertClass(u, q.classId);
    const [students, recs] = await Promise.all([
      this.db.student.findMany({
        where: { classId: q.classId, deletedAt: null },
        select: { id: true, firstName: true, lastName: true, matricule: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      this.db.absence.findMany({ where: { date: day(q.date), student: { classId: q.classId } } }),
    ]);
    const by = new Map(recs.map((r) => [r.studentId, r]));
    return students.map((s) => ({ ...s, mark: by.get(s.id)?.kind ?? 'PRESENT', status: by.get(s.id)?.status ?? null }));
  }

  async rollCall(u: AuthUser, dto: RollCallDto) {
    await this.assertClass(u, dto.classId);
    const d = day(dto.date);
    const ids = dto.entries.map((e) => e.studentId);
    const valid = await this.db.student.findMany({ where: { id: { in: ids }, classId: dto.classId, deletedAt: null }, select: { id: true, firstName: true, lastName: true } });
    if (valid.length !== new Set(ids).size) throw new BadRequestException("Un élève n'appartient pas à cette classe");
    const names = new Map(valid.map((s) => [s.id, `${s.firstName} ${s.lastName}`]));
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    const existing = await this.db.absence.findMany({ where: { date: d, studentId: { in: ids } } });
    const ex = new Map(existing.map((e) => [e.studentId, e]));

    const ops: any[] = [];
    const newly: { id: string; kind: string }[] = [];
    let created = 0, updated = 0, removed = 0;
    for (const e of dto.entries) {
      const cur = ex.get(e.studentId);
      if (e.mark === 'PRESENT') {
        if (cur && cur.status === 'UNJUSTIFIED') { ops.push(this.db.absence.delete({ where: { id: cur.id } })); removed++; }
      } else if (cur) {
        if (cur.kind !== e.mark) { ops.push(this.db.absence.update({ where: { id: cur.id }, data: { kind: e.mark as AttendanceKind } })); updated++; }
      } else {
        ops.push(this.db.absence.create({ data: { schoolId: u.schoolId!, studentId: e.studentId, date: d, kind: e.mark as AttendanceKind, schoolYear: school.currentYear, recordedById: u.sub } }));
        newly.push({ id: e.studentId, kind: e.mark }); created++;
      }
    }
    if (ops.length) await this.db.$transaction(ops);

    if (newly.length) {
      const links = await this.db.parentStudent.findMany({ where: { studentId: { in: newly.map((n) => n.id) } } });
      for (const n of newly) {
        await this.notif.notify(u.schoolId!, links.filter((l) => l.studentId === n.id).map((l) => l.parentId), {
          type: 'ABSENCE', title: `${KIND[n.kind]} signalée`, body: `${names.get(n.id)} - ${fr(d)}`, link: '/attendance',
        });
      }
    }
    await this.audit.log(u, 'ROLL_CALL', 'SchoolClass', dto.classId, null, { date: dto.date, created, updated, removed });
    return { created, updated, removed };
  }

  async justify(u: AuthUser, id: string, dto: JustifyDto) {
    const a = await this.db.absence.findFirst({ where: { id, student: this.students.visibleWhere(u) }, include: { student: { select: { firstName: true, lastName: true } } } });
    if (!a) throw new NotFoundException('Absence introuvable');
    if (a.status === 'JUSTIFIED' || a.status === 'PENDING') throw new ConflictException('Cette absence est déjà justifiée ou en attente de validation');
    const after = await this.db.absence.update({ where: { id }, data: { status: 'PENDING', reason: dto.reason.trim(), justifiedAt: new Date() } });
    const admins = await this.db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } });
    await this.notif.notify(u.schoolId!, admins.map((x) => x.id), {
      type: 'JUSTIFICATION', title: 'Justification à valider', body: `${a.student.firstName} ${a.student.lastName} - ${fr(a.date)}`, link: '/attendance',
    });
    await this.audit.log(u, 'ABSENCE_JUSTIFY', 'Absence', id, a, after);
    return after;
  }

  async review(u: AuthUser, id: string, dto: ReviewDto) {
    const a = await this.db.absence.findFirst({ where: { id }, include: { student: { select: { id: true, firstName: true, lastName: true } } } });
    if (!a) throw new NotFoundException('Absence introuvable');
    if (a.status !== 'PENDING') throw new ConflictException('Seules les justifications en attente peuvent être traitées');
    const after = await this.db.absence.update({ where: { id }, data: { status: dto.approve ? 'JUSTIFIED' : 'REJECTED', note: dto.comment?.trim() || a.note } });
    const parents = await this.db.parentStudent.findMany({ where: { studentId: a.studentId } });
    await this.notif.notify(u.schoolId!, parents.map((p) => p.parentId), {
      type: 'JUSTIFICATION', title: dto.approve ? 'Justification acceptée' : 'Justification refusée',
      body: `${a.student.firstName} ${a.student.lastName} - ${fr(a.date)}`, link: '/attendance',
    });
    await this.audit.log(u, 'ABSENCE_REVIEW', 'Absence', id, a, after);
    return after;
  }

  async remove(u: AuthUser, id: string) {
    const before = await this.db.absence.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Absence introuvable');
    await this.db.absence.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'Absence', id, before, null);
    return { deleted: true };
  }
}

@Controller('absences')
export class AbsencesController {
  constructor(private s: AbsencesService) {}

  @Roles(Role.ADMIN, Role.TEACHER, Role.PARENT, Role.STUDENT) @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: ListQuery) { return this.s.list(u, q); }
  @Roles(Role.ADMIN, Role.TEACHER) @Get('roster')
  roster(@CurrentUser() u: AuthUser, @Query() q: RosterQuery) { return this.s.roster(u, q); }
  @Roles(Role.ADMIN, Role.TEACHER) @Put('roll-call')
  rollCall(@CurrentUser() u: AuthUser, @Body() dto: RollCallDto) { return this.s.rollCall(u, dto); }
  @Roles(Role.PARENT) @Post(':id/justify')
  justify(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: JustifyDto) { return this.s.justify(u, id, dto); }
  @Roles(Role.ADMIN) @Patch(':id/review')
  review(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto) { return this.s.review(u, id, dto); }
  @Roles(Role.ADMIN) @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.remove(u, id); }
}
