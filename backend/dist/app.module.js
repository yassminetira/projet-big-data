"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const throttler_1 = require("@nestjs/throttler");
const core_module_1 = require("./core/core.module");
const guards_1 = require("./common/guards");
const tenant_interceptor_1 = require("./common/tenant.interceptor");
const prisma_exception_filter_1 = require("./common/prisma-exception.filter");
const auth_module_1 = require("./auth/auth.module");
const schools_module_1 = require("./schools/schools.module");
const users_module_1 = require("./users/users.module");
const academic_module_1 = require("./academic/academic.module");
const students_module_1 = require("./students/students.module");
const grades_module_1 = require("./grades/grades.module");
const payments_module_1 = require("./payments/payments.module");
const messages_module_1 = require("./messages/messages.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true }),
            throttler_1.ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
            jwt_1.JwtModule.registerAsync({
                global: true,
                inject: [config_1.ConfigService],
                useFactory: (c) => ({
                    secret: c.getOrThrow('JWT_SECRET'),
                    signOptions: { expiresIn: (c.get('JWT_EXPIRES_IN') ?? '8h') },
                }),
            }),
            core_module_1.CoreModule,
            auth_module_1.AuthModule,
            schools_module_1.SchoolsModule,
            users_module_1.UsersModule,
            academic_module_1.AcademicModule,
            students_module_1.StudentsModule,
            grades_module_1.GradesModule,
            payments_module_1.PaymentsModule,
            messages_module_1.MessagesModule,
        ],
        providers: [
            { provide: core_1.APP_GUARD, useClass: throttler_1.ThrottlerGuard },
            { provide: core_1.APP_GUARD, useClass: guards_1.JwtAuthGuard },
            { provide: core_1.APP_GUARD, useClass: guards_1.RolesGuard },
            { provide: core_1.APP_INTERCEPTOR, useClass: tenant_interceptor_1.TenantInterceptor },
            { provide: core_1.APP_FILTER, useClass: prisma_exception_filter_1.PrismaExceptionFilter },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map