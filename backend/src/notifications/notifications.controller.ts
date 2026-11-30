import { Controller, Get, Injectable, Logger, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../common/decorators';
import { PrismaService } from '../core/prisma.service';

@Injectable()
export class NotificationsService {
  private readonly log = new Logger('Notifications');
  constructor(private prisma: PrismaService) {}

  /** Une notification ne doit jamais faire echouer l'action principale. */
  async notify(schoolId: string, userIds: string[], n: { type: string; title: string; body?: string; link?: string }) {
    const ids = [...new Set(userIds)];
    if (!ids.length) return;
    try {
      await this.prisma.db.notification.createMany({
        data: ids.map((userId) => ({ schoolId, userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link ?? null })),
      });
    } catch (e) {
      this.log.error(`Notification non enregistree : ${(e as Error).message}`);
    }
  }
}

@Controller('notifications')
export class NotificationsController {
  constructor(private prisma: PrismaService) {}
  private get db() { return this.prisma.db; }

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.db.notification.findMany({ where: { userId: u.sub }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  @Get('unread-count')
  async unread(@CurrentUser() u: AuthUser) {
    return { count: await this.db.notification.count({ where: { userId: u.sub, readAt: null } }) };
  }

  @Post('read-all')
  async readAll(@CurrentUser() u: AuthUser) {
    await this.db.notification.updateMany({ where: { userId: u.sub, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Post(':id/read')
  async read(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.db.notification.updateMany({ where: { id, userId: u.sub, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }
}
