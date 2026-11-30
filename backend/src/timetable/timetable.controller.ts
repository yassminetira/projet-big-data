import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Prisma, Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export class SlotDto {
  @IsUUID() classId: string;
  @IsUUID() subjectId: string;
  @IsUUID() teacherId: string;
  @IsOptional() @IsUUID() roomId?: string | null;
  @IsInt() @Min(1) @Max(7) weekday: number;
  @Matches(HHMM, { message: 'Heure de début invalide (HH:MM)' }) start: string;
  @Matches(HHMM, { message: 'Heure de fin invalide (HH:MM)' }) end: string;
}
class UpdateSlotDto extends PartialType(SlotDto) {}
class ListQuery {
  @IsOptional() @IsUUID() classId?: string;
  @IsOptional() @IsUUID() teacherId?: string;
  @IsOptional() @IsUUID() roomId?: string;
  @IsOptional() @IsString() year?: string;
}

interface Slot { classId: string; subjectId: string; teacherId: string; roomId: string | null; weekday: number; startMin: number; endMin: number; schoolYear: string }

@Injectable()
export class TimetableService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private get db() { return this.prisma.db; }

  private include = {
    class: { select: { id: true, level: true, section: true } },
    subject: { select: { id: true, name: true } },
    teacher: { select: { id: true, firstName: true, lastName: true } },
    room: { select: { id: true, name: true } },
  } as const;

  /** Valide les references puis detecte les conflits : meme enseignant, meme classe ou meme salle sur un creneau qui se chevauche. */
  private async check(s: Slot, ignoreId?: string) {
    if (s.startMin >= s.endMin) throw new BadRequestException("L'heure de fin doit être après l'heure de début");
    const [cls, subject, teacher] = await Promise.all([
      this.db.schoolClass.findFirst({ where: { id: s.classId } }),
      this.db.subject.findFirst({ where: { id: s.subjectId } }),
      this.db.user.findFirst({ where: { id: s.teacherId, role: 'TEACHER', isActive: true } }),
    ]);
    if (!cls || !subject || !teacher) throw new BadRequestException('Classe, matière ou enseignant invalide');
    if (s.roomId) {
      const room = await this.db.room.findFirst({ where: { id: s.roomId } });
      if (!room) throw new BadRequestException('Salle invalide');
      if (!room.isAvailable) throw new BadRequestException('Cette salle est indisponible');
    }
    const or: Prisma.TimetableSlotWhereInput[] = [{ teacherId: s.teacherId }, { classId: s.classId }];
    if (s.roomId) or.push({ roomId: s.roomId });
    const clash = await this.db.timetableSlot.findMany({
      where: {
        weekday: s.weekday, schoolYear: s.schoolYear, startMin: { lt: s.endMin }, endMin: { gt: s.startMin },
        ...(ignoreId ? { id: { not: ignoreId } } : {}), OR: or,
      },
      include: { class: true, teacher: { select: { firstName: true, lastName: true } }, room: true },
    });
    if (clash.length) {
      const msgs: string[] = [];
      for (const c of clash) {
        const when = `${hhmm(c.startMin)}-${hhmm(c.endMin)}`;
        if (c.teacherId === s.teacherId) msgs.push(`L'enseignant ${c.teacher.firstName} ${c.teacher.lastName} a déjà cours avec ${c.class.level} ${c.class.section} (${when})`);
        if (c.classId === s.classId) msgs.push(`La classe ${c.class.level} ${c.class.section} a déjà un cours (${when})`);
        if (s.roomId && c.roomId === s.roomId) msgs.push(`La salle ${c.room?.name ?? ''} est déjà occupée (${when})`);
      }
      throw new ConflictException(`Conflit d'horaire : ${[...new Set(msgs)].join(' ; ')}`);
    }
  }

  async list(u: AuthUser, q: ListQuery) {
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    let scope: Prisma.TimetableSlotWhereInput = {};
    if (u.role === 'TEACHER') scope = { teacherId: u.sub };
    else if (u.role === 'PARENT') scope = { class: { students: { some: { deletedAt: null, parents: { some: { parentId: u.sub } } } } } };
    else if (u.role === 'STUDENT') scope = { class: { students: { some: { deletedAt: null, userId: u.sub } } } };
    else scope = { ...(q.classId ? { classId: q.classId } : {}), ...(q.teacherId ? { teacherId: q.teacherId } : {}), ...(q.roomId ? { roomId: q.roomId } : {}) };
    return this.db.timetableSlot.findMany({
      where: { schoolYear: q.year ?? school.currentYear, ...scope },
      include: this.include,
      orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }],
      take: 1000,
    });
  }

  async create(u: AuthUser, dto: SlotDto) {
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    const s: Slot = { classId: dto.classId, subjectId: dto.subjectId, teacherId: dto.teacherId, roomId: dto.roomId ?? null, weekday: dto.weekday, startMin: toMin(dto.start), endMin: toMin(dto.end), schoolYear: school.currentYear };
    await this.check(s);
    const created = await this.db.timetableSlot.create({ data: { ...s, schoolId: u.schoolId! }, include: this.include });
    await this.audit.log(u, 'CREATE', 'TimetableSlot', created.id, null, s);
    return created;
  }

  async update(u: AuthUser, id: string, dto: UpdateSlotDto) {
    const before = await this.db.timetableSlot.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Créneau introuvable');
    const next: Slot = {
      classId: dto.classId ?? before.classId, subjectId: dto.subjectId ?? before.subjectId, teacherId: dto.teacherId ?? before.teacherId,
      roomId: dto.roomId !== undefined ? dto.roomId : before.roomId, weekday: dto.weekday ?? before.weekday,
      startMin: dto.start ? toMin(dto.start) : before.startMin, endMin: dto.end ? toMin(dto.end) : before.endMin, schoolYear: before.schoolYear,
    };
    await this.check(next, id);
    const after = await this.db.timetableSlot.update({ where: { id }, data: next, include: this.include });
    await this.audit.log(u, 'UPDATE', 'TimetableSlot', id, before, next);
    return after;
  }

  async remove(u: AuthUser, id: string) {
    const before = await this.db.timetableSlot.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Créneau introuvable');
    await this.db.timetableSlot.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'TimetableSlot', id, before, null);
    return { deleted: true };
  }
}

@Controller('timetable')
export class TimetableController {
  constructor(private s: TimetableService) {}

  @Roles(Role.ADMIN, Role.TEACHER, Role.PARENT, Role.STUDENT) @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: ListQuery) { return this.s.list(u, q); }
  @Roles(Role.ADMIN) @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: SlotDto) { return this.s.create(u, dto); }
  @Roles(Role.ADMIN) @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSlotDto) { return this.s.update(u, id, dto); }
  @Roles(Role.ADMIN) @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.remove(u, id); }
}
