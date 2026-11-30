import { BadRequestException, Body, Controller, Get, Injectable, Post } from '@nestjs/common';
import { Audience, Role } from '@prisma/client';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { NotificationsService } from '../notifications/notifications.controller';

class CreateAnnouncementDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsString() @IsNotEmpty() @MaxLength(10000) body: string;
  @IsEnum(Audience) audience: Audience;
  @IsOptional() @IsBoolean() important?: boolean;
  @IsOptional() @IsUUID() correctsId?: string;
}

const VISIBLE: Record<string, Audience[]> = {
  TEACHER: ['ALL', 'TEACHERS', 'STAFF'], ACCOUNTANT: ['ALL', 'STAFF'], PARENT: ['ALL', 'PARENTS'], STUDENT: ['ALL', 'STUDENTS'],
};
const TARGET: Record<Audience, Role[] | null> = {
  ALL: null, PARENTS: ['PARENT'], TEACHERS: ['TEACHER'], STUDENTS: ['STUDENT'], STAFF: ['ADMIN', 'TEACHER', 'ACCOUNTANT'],
};

@Injectable()
export class AnnouncementsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private notif: NotificationsService) {}
  private get db() { return this.prisma.db; }

  list(u: AuthUser) {
    return this.db.announcement.findMany({
      where: u.role === 'ADMIN' ? {} : { audience: { in: VISIBLE[u.role] ?? ['ALL'] } },
      include: { author: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async create(u: AuthUser, dto: CreateAnnouncementDto) {
    if (dto.correctsId && !(await this.db.announcement.findFirst({ where: { id: dto.correctsId } })))
      throw new BadRequestException('Annonce à corriger introuvable');
    const a = await this.db.announcement.create({
      data: { schoolId: u.schoolId!, authorId: u.sub, title: dto.title.trim(), body: dto.body, audience: dto.audience, important: !!dto.important, correctsId: dto.correctsId ?? null },
    });
    const roles = TARGET[dto.audience];
    const users = await this.db.user.findMany({ where: { isActive: true, id: { not: u.sub }, ...(roles ? { role: { in: roles } } : {}) }, select: { id: true } });
    await this.notif.notify(u.schoolId!, users.map((x) => x.id), {
      type: 'ANNOUNCEMENT', title: `${dto.important ? 'Important : ' : ''}${a.title}`, body: dto.body.slice(0, 140), link: '/announcements',
    });
    await this.audit.log(u, 'CREATE', 'Announcement', a.id, null, { title: a.title, audience: a.audience });
    return a;
  }
}

/** Une annonce publiee est immuable : aucune route de modification ni de suppression. */
@Controller('announcements')
export class AnnouncementsController {
  constructor(private s: AnnouncementsService) {}

  @Get() list(@CurrentUser() u: AuthUser) { return this.s.list(u); }
  @Roles(Role.ADMIN) @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreateAnnouncementDto) { return this.s.create(u, dto); }
}
