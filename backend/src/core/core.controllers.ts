import { Controller, Get } from '@nestjs/common';
import { Role } from '@prisma/client';
import { SkipThrottle } from '@nestjs/throttler';
import { Public, Roles } from '../common/decorators';
import { PrismaService } from './prisma.service';

@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {}

  @Public() @SkipThrottle() @Get()
  async check() {
    await this.prisma.ping();
    return { status: 'ok', time: new Date().toISOString() };
  }
}

@Controller('audit')
export class AuditController {
  constructor(private prisma: PrismaService) {}

  @Roles(Role.ADMIN) @Get()
  list() {
    return this.prisma.db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  }
}
