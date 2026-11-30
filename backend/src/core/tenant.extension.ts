import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { tenantStorage } from '../common/tenant-context';

const TENANT_MODELS = new Set([
  'User', 'Student', 'ParentStudent', 'SchoolClass', 'Subject', 'TeacherAssignment',
  'Evaluation', 'Grade', 'FeeSchedule', 'Payment', 'Message', 'MessageRecipient', 'AuditLog',
  'Room', 'TimetableSlot', 'Absence', 'Announcement', 'Notification',
  'Homework', 'Submission', 'Attachment', 'HomeworkSeen', 'SchoolEvent',
]);
const FILTERED = new Set([
  'findFirst', 'findFirstOrThrow', 'findMany', 'findUnique', 'findUniqueOrThrow',
  'count', 'aggregate', 'groupBy', 'update', 'updateMany', 'delete', 'deleteMany',
]);

export const tenantExtension = Prisma.defineExtension({
  name: 'tenant-isolation',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!TENANT_MODELS.has(model)) return query(args);
        const ctx = tenantStorage.getStore();
        if (!ctx) throw new ForbiddenException('Contexte école manquant');
        if (ctx.bypass) return query(args);
        if (!ctx.schoolId) throw new ForbiddenException('Aucune école associée à ce compte');
        const schoolId = ctx.schoolId;
        const a = args as any;
        if (FILTERED.has(operation)) a.where = { ...(a.where ?? {}), schoolId };
        else if (operation === 'create') a.data = { ...a.data, schoolId };
        else if (operation === 'createMany')
          a.data = Array.isArray(a.data) ? a.data.map((d: any) => ({ ...d, schoolId })) : { ...a.data, schoolId };
        else if (operation === 'upsert') {
          a.where = { ...a.where, schoolId };
          a.create = { ...a.create, schoolId };
        }
        return query(a);
      },
    },
  },
});
