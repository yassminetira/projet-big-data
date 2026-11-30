import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AuditController, HealthController } from './core.controllers';
import { MailService } from './mail.service';
import { PdfService } from './pdf.service';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  controllers: [HealthController, AuditController],
  providers: [PrismaService, MailService, AuditService, PdfService],
  exports: [PrismaService, MailService, AuditService, PdfService],
})
export class CoreModule {}
