"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoreModule = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("./audit.service");
const core_controllers_1 = require("./core.controllers");
const mail_service_1 = require("./mail.service");
const pdf_service_1 = require("./pdf.service");
const prisma_service_1 = require("./prisma.service");
let CoreModule = class CoreModule {
};
exports.CoreModule = CoreModule;
exports.CoreModule = CoreModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        controllers: [core_controllers_1.HealthController, core_controllers_1.AuditController],
        providers: [prisma_service_1.PrismaService, mail_service_1.MailService, audit_service_1.AuditService, pdf_service_1.PdfService],
        exports: [prisma_service_1.PrismaService, mail_service_1.MailService, audit_service_1.AuditService, pdf_service_1.PdfService],
    })
], CoreModule);
//# sourceMappingURL=core.module.js.map