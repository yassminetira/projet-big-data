"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tenantExtension = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const tenant_context_1 = require("../common/tenant-context");
const TENANT_MODELS = new Set([
    'User', 'Student', 'ParentStudent', 'SchoolClass', 'Subject', 'TeacherAssignment',
    'Evaluation', 'Grade', 'FeeSchedule', 'Payment', 'Message', 'MessageRecipient', 'AuditLog',
]);
const FILTERED = new Set([
    'findFirst', 'findFirstOrThrow', 'findMany', 'findUnique', 'findUniqueOrThrow',
    'count', 'aggregate', 'groupBy', 'update', 'updateMany', 'delete', 'deleteMany',
]);
exports.tenantExtension = client_1.Prisma.defineExtension({
    name: 'tenant-isolation',
    query: {
        $allModels: {
            async $allOperations({ model, operation, args, query }) {
                if (!TENANT_MODELS.has(model))
                    return query(args);
                const ctx = tenant_context_1.tenantStorage.getStore();
                if (!ctx)
                    throw new common_1.ForbiddenException('Contexte école manquant');
                if (ctx.bypass)
                    return query(args);
                if (!ctx.schoolId)
                    throw new common_1.ForbiddenException('Aucune école associée à ce compte');
                const schoolId = ctx.schoolId;
                const a = args;
                if (FILTERED.has(operation))
                    a.where = { ...(a.where ?? {}), schoolId };
                else if (operation === 'create')
                    a.data = { ...a.data, schoolId };
                else if (operation === 'createMany')
                    a.data = Array.isArray(a.data) ? a.data.map((d) => ({ ...d, schoolId })) : { ...a.data, schoolId };
                else if (operation === 'upsert') {
                    a.where = { ...a.where, schoolId };
                    a.create = { ...a.create, schoolId };
                }
                return query(a);
            },
        },
    },
});
//# sourceMappingURL=tenant.extension.js.map