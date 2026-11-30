import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../common/decorators';
import { PrismaService } from './prisma.service';

const j = (v: unknown) => (v == null ? Prisma.DbNull : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue));

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  log(u: AuthUser, action: string, entity: string, entityId?: string, before?: unknown, after?: unknown) {
    return this.prisma.db.auditLog.create({
      data: { schoolId: u.schoolId, userId: u.sub, action, entity, entityId, before: j(before), after: j(after) },
    });
  }
}
