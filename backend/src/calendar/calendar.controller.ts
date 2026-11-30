import { BadRequestException, Body, Controller, Delete, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { EventType, Role } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { classRecipients, classScope, homeworkScope, inTz } from '../homework/scope';
import { NotificationsService } from '../notifications/notifications.controller';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

class CalQuery {
  @Matches(DATE) from: string;
  @Matches(DATE) to: string;
}
export class EventDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsEnum(EventType) type: EventType;
  @Matches(DATE, { message: 'Date invalide (AAAA-MM-JJ)' }) date: string;
  @IsOptional() @Matches(HHMM, { message: 'Heure invalide (HH:MM)' }) start?: string | null;
  @IsOptional() @IsUUID() classId?: string | null;
}
class UpdateEventDto extends PartialType(EventDto) {}

@Injectable()
export class CalendarService {
  constructor(private prisma: PrismaService, private audit: AuditService, private notif: NotificationsService) {}
  private get db() { return this.prisma.db; }

  async get(u: AuthUser, q: CalQuery) {
    const from = dayDate(q.from);
    const to = new Date(`${q.to}T23:59:59.999Z`);
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || to < from || to.getTime() - from.getTime() > 100 * 864e5) throw new BadRequestException('Période invalide');
    const margin = 864e5;
    const scope = classScope(u);
    const admin = u.role === 'ADMIN';
    const staff = admin || u.role === 'TEACHER';
    const [hws, evals, events]: any[] = await Promise.all([
      this.db.homework.findMany({
        where: { dueDate: { gte: new Date(from.getTime() - margin), lte: new Date(to.getTime() + margin) }, ...homeworkScope(u) },
        include: { class: { select: { level: true, section: true } }, subject: { select: { name: true } } }, take: 500,
      }),
      this.db.evaluation.findMany({
        where: { date: { gte: from, lte: to }, class: scope },
        include: { class: { select: { level: true, section: true } }, subject: { select: { name: true } } }, take: 500,
      }),
      this.db.schoolEvent.findMany({
        where: { date: { gte: from, lte: to }, OR: [{ classId: null }, { class: scope }] },
        include: { class: { select: { level: true, section: true } } }, take: 500,
      }),
    ]);

    const items: any[] = [
      ...hws.map((h: any) => ({
        id: `hw:${h.id}`, ref: h.id, type: 'HOMEWORK', title: h.title, ...inTz(h.dueDate),
        subtitle: `${h.subject.name} - ${h.class.level} ${h.class.section}`, link: '/homework',
      })),
      ...evals.map((e: any) => ({
        id: `ev:${e.id}`, ref: e.id, type: e.kind, title: e.title, date: e.date.toISOString().slice(0, 10), time: null,
        subtitle: `${e.subject.name} - ${e.class.level} ${e.class.section}`, link: staff ? '/grades' : undefined,
      })),
      ...events.map((e: any) => ({
        id: `se:${e.id}`, ref: e.id, type: e.type, title: e.title, date: e.date.toISOString().slice(0, 10),
        time: e.startMin != null ? hhmm(e.startMin) : null,
        subtitle: [e.class ? `${e.class.level} ${e.class.section}` : 'Tout l\'établissement', e.description].filter(Boolean).join(' - '),
        editable: admin,
        event: admin ? { id: e.id, title: e.title, description: e.description ?? '', type: e.type, date: e.date.toISOString().slice(0, 10), start: e.startMin != null ? hhmm(e.startMin) : '', classId: e.classId ?? '' } : undefined,
      })),
    ].filter((i) => i.date >= q.from && i.date <= q.to);
    items.sort((a, b) => `${a.date} ${a.time ?? '00:00'}`.localeCompare(`${b.date} ${b.time ?? '00:00'}`));
    return items;
  }

  private async checkClass(classId?: string | null) {
    if (classId && !(await this.db.schoolClass.findFirst({ where: { id: classId } }))) throw new BadRequestException('Classe invalide');
  }

  async create(u: AuthUser, dto: EventDto) {
    await this.checkClass(dto.classId);
    const ev = await this.db.schoolEvent.create({
      data: {
        schoolId: u.schoolId!, title: dto.title.trim(), description: dto.description?.trim() || null, type: dto.type,
        date: dayDate(dto.date), startMin: dto.start ? toMin(dto.start) : null, classId: dto.classId ?? null, createdById: u.sub,
      },
    });
    const to = dto.classId
      ? await classRecipients(this.db, dto.classId)
      : (await this.db.user.findMany({ where: { isActive: true, id: { not: u.sub } }, select: { id: true } })).map((x: any) => x.id as string);
    await this.notif.notify(u.schoolId!, to, {
      type: 'EVENT', title: ev.title, body: `${new Date(`${dto.date}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })}${dto.start ? ` à ${dto.start}` : ''}`, link: '/calendar',
    });
    await this.audit.log(u, 'CREATE', 'SchoolEvent', ev.id, null, { title: ev.title, type: ev.type, date: dto.date });
    return ev;
  }

  async update(u: AuthUser, id: string, dto: UpdateEventDto) {
    const before = await this.db.schoolEvent.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Événement introuvable');
    if (dto.classId !== undefined) await this.checkClass(dto.classId);
    const after = await this.db.schoolEvent.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.date ? { date: dayDate(dto.date) } : {}),
        ...(dto.start !== undefined ? { startMin: dto.start ? toMin(dto.start) : null } : {}),
        ...(dto.classId !== undefined ? { classId: dto.classId || null } : {}),
      },
    });
    await this.audit.log(u, 'UPDATE', 'SchoolEvent', id, before, after);
    return after;
  }

  async remove(u: AuthUser, id: string) {
    const before = await this.db.schoolEvent.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Événement introuvable');
    await this.db.schoolEvent.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'SchoolEvent', id, before, null);
    return { deleted: true };
  }
}

@Controller('calendar')
export class CalendarController {
  constructor(private s: CalendarService) {}
  @Roles(Role.ADMIN, Role.TEACHER, Role.PARENT, Role.STUDENT, Role.ACCOUNTANT) @Get()
  get(@CurrentUser() u: AuthUser, @Query() q: CalQuery) { return this.s.get(u, q); }
}

@Roles(Role.ADMIN)
@Controller('events')
export class EventsController {
  constructor(private s: CalendarService) {}
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: EventDto) { return this.s.create(u, dto); }
  @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEventDto) { return this.s.update(u, id, dto); }
  @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.remove(u, id); }
}
