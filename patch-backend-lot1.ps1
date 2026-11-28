# Lot 1 (backend) : parametres ecole, soldes, destinataires, modification d'un controle. Aucune migration.
param([string]$Root = (Get-Location).Path)
$ErrorActionPreference = 'Stop'
if ('é'.Length -ne 1) { throw 'Enregistre ce script en UTF-8 AVEC BOM (voir la commande de conversion).' }
$Utf8 = New-Object System.Text.UTF8Encoding $false
function W([string]$Rel, [string]$Content) {
    $p = Join-Path $Root $Rel
    New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null
    [System.IO.File]::WriteAllText($p, ($Content.Replace("`r`n", "`n").TrimEnd() + "`n"), $Utf8)
    Write-Host "  + $Rel"
}

W 'backend\src\school-settings\school-settings.controller.ts' @'
import {
  BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException,
  Param, ParseUUIDPipe, Patch, Query,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { IsDateString, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Matches, Max, Min, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';

const r2 = (n: number) => Math.round(n * 100) / 100;

class UpdateSchoolSettingsDto {
  @IsOptional() @Matches(/^\d{4}-\d{4}$/, { message: 'Format attendu : 2026-2027' }) currentYear?: string;
  @IsOptional() @IsString() @MinLength(2) name?: string;
}

class UpdateEvalDto {
  @IsOptional() @IsString() @IsNotEmpty() title?: string;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsInt() @Min(1) @Max(3) term?: number;
  @IsOptional() @IsNumber() @IsPositive() maxScore?: number;
}

/** Paramètres de l'école de l'utilisateur connecté (l'école vient du jeton, jamais de l'URL). */
@Controller('school')
export class SchoolSettingsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private id(u: AuthUser): string {
    if (!u.schoolId) throw new ForbiddenException('Aucune école associée à ce compte');
    return u.schoolId;
  }

  @Get()
  get(@CurrentUser() u: AuthUser) {
    return this.prisma.db.school.findUniqueOrThrow({
      where: { id: this.id(u) },
      select: { id: true, name: true, currentYear: true },
    });
  }

  @Roles(Role.ADMIN) @Patch()
  async update(@CurrentUser() u: AuthUser, @Body() dto: UpdateSchoolSettingsDto) {
    const id = this.id(u);
    const before = await this.prisma.db.school.findUniqueOrThrow({ where: { id }, select: { name: true, currentYear: true } });
    const after = await this.prisma.db.school.update({ where: { id }, data: dto, select: { id: true, name: true, currentYear: true } });
    await this.audit.log(u, 'UPDATE', 'School', id, before, after);
    return after;
  }

  /** Soldes de tous les élèves : dû (grille du niveau) - payé. */
  @Roles(Role.ADMIN, Role.ACCOUNTANT) @Get('balances')
  async balances(@CurrentUser() u: AuthUser, @Query('year') year?: string) {
    const db = this.prisma.db;
    const school = await db.school.findUniqueOrThrow({ where: { id: this.id(u) } });
    const y = year ?? school.currentYear;
    const [students, fees, pays] = await Promise.all([
      db.student.findMany({
        where: { deletedAt: null },
        select: { id: true, firstName: true, lastName: true, matricule: true, class: { select: { level: true, section: true } } },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        take: 2000,
      }),
      db.feeSchedule.findMany({ where: { schoolYear: y }, select: { level: true, amount: true } }),
      db.payment.findMany({ where: { schoolYear: y, deletedAt: null }, select: { studentId: true, amount: true } }),
    ]);
    const feeByLevel = new Map<string, number>();
    for (const f of fees) feeByLevel.set(f.level, (feeByLevel.get(f.level) ?? 0) + Number(f.amount));
    const paidBy = new Map<string, number>();
    for (const p of pays) paidBy.set(p.studentId, (paidBy.get(p.studentId) ?? 0) + Number(p.amount));
    return {
      year: y,
      rows: students.map((s) => {
        const due = s.class ? feeByLevel.get(s.class.level) ?? 0 : 0;
        const paid = paidBy.get(s.id) ?? 0;
        return {
          studentId: s.id, firstName: s.firstName, lastName: s.lastName, matricule: s.matricule,
          className: s.class ? `${s.class.level} ${s.class.section}` : null,
          due: r2(due), paid: r2(paid), remaining: r2(due - paid),
        };
      }),
    };
  }
}

/** Destinataires autorisés (mêmes règles que MessagesService.canMessage). */
@Controller('directory')
export class DirectoryController {
  constructor(private prisma: PrismaService) {}

  @Get('recipients')
  recipients(@CurrentUser() u: AuthUser) {
    const base: Prisma.UserWhereInput = { isActive: true, id: { not: u.sub } };
    let where: Prisma.UserWhereInput;
    switch (u.role) {
      case 'ADMIN':
        where = base; break;
      case 'ACCOUNTANT':
        where = { ...base, role: { in: [Role.ADMIN, Role.PARENT] } }; break;
      case 'TEACHER':
        where = { ...base, OR: [
          { role: Role.ADMIN },
          { role: Role.PARENT, children: { some: { student: { deletedAt: null, class: { assignments: { some: { teacherId: u.sub } } } } } } },
        ] };
        break;
      case 'PARENT':
        where = { ...base, OR: [
          { role: Role.ADMIN },
          { role: Role.TEACHER, assignments: { some: { class: { students: { some: { deletedAt: null, parents: { some: { parentId: u.sub } } } } } } } },
        ] };
        break;
      default:
        where = { ...base, role: Role.ADMIN };
    }
    return this.prisma.db.user.findMany({
      where,
      select: { id: true, firstName: true, lastName: true, role: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 500,
    });
  }
}

/** Modification d'un contrôle (titre, date, trimestre, barème). */
@Controller('evaluations')
export class EvaluationsPatchController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Roles(Role.ADMIN, Role.TEACHER) @Patch(':id')
  async update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEvalDto) {
    const db = this.prisma.db;
    const before = await db.evaluation.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('Évaluation introuvable');
    if (u.role === 'TEACHER') {
      const n = await db.teacherAssignment.count({ where: { teacherId: u.sub, classId: before.classId, subjectId: before.subjectId } });
      if (!n) throw new ForbiddenException("Vous n'enseignez pas cette matière dans cette classe");
    }
    if (dto.maxScore !== undefined && (await db.grade.count({ where: { evaluationId: id, score: { gt: dto.maxScore } } })))
      throw new BadRequestException('Certaines notes dépassent le nouveau barème');
    const after = await db.evaluation.update({
      where: { id },
      data: { ...dto, date: dto.date ? new Date(dto.date) : undefined },
    });
    await this.audit.log(u, 'UPDATE', 'Evaluation', id, before, after);
    return after;
  }
}
'@

W 'backend\src\school-settings\school-settings.module.ts' @'
import { Module } from '@nestjs/common';
import { DirectoryController, EvaluationsPatchController, SchoolSettingsController } from './school-settings.controller';

@Module({ controllers: [SchoolSettingsController, DirectoryController, EvaluationsPatchController] })
export class SchoolSettingsModule {}
'@

W 'backend\test\lot1.e2e-spec.ts' @'
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Lot 1 : soldes, destinataires, contrôles (nécessite SEED_DEMO=true npm run seed)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const login = async (email: string) =>
    (await http().post('/api/auth/login').send({ email, password: 'Passw0rd!' }).expect(201)).body.accessToken as string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const ids = (rows: any[]) => rows.map((x) => x.studentId ?? x.id);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it("soldes, destinataires et contrôles restent dans l'école", async () => {
    const ta = await login('admin.a@demo.tn');
    const tb = await login('admin.b@demo.tn');

    const balA = (await http().get('/api/school/balances').set(auth(ta)).expect(200)).body.rows;
    const balB = (await http().get('/api/school/balances').set(auth(tb)).expect(200)).body.rows;
    expect(balA.length).toBeGreaterThan(0);
    expect(ids(balA).some((i: string) => ids(balB).includes(i))).toBe(false);

    const recA = (await http().get('/api/directory/recipients').set(auth(ta)).expect(200)).body;
    const recB = (await http().get('/api/directory/recipients').set(auth(tb)).expect(200)).body;
    expect(recA.length).toBeGreaterThan(0);
    expect(ids(recA).some((i: string) => ids(recB).includes(i))).toBe(false);

    const evB = (await http().get('/api/evaluations').set(auth(tb)).expect(200)).body[0];
    await http().patch(`/api/evaluations/${evB.id}`).set(auth(ta)).send({ title: 'Hack' }).expect(404);
  });

  it("un parent ne peut ni modifier l'école ni voir les soldes", async () => {
    const t = await login('parent.a@demo.tn');
    await http().patch('/api/school').set(auth(t)).send({ currentYear: '2030-2031' }).expect(403);
    await http().get('/api/school/balances').set(auth(t)).expect(403);
  });
});
'@

# Enregistre le module dans app.module.ts
$p = Join-Path $Root 'backend\src\app.module.ts'
$t = [System.IO.File]::ReadAllText($p, $Utf8)
if ($t.Contains('SchoolSettingsModule')) { Write-Host '  = app.module.ts deja a jour' }
else {
    $t = $t.Replace("import { MessagesModule } from './messages/messages.module';", "import { MessagesModule } from './messages/messages.module';`nimport { SchoolSettingsModule } from './school-settings/school-settings.module';")
    $t = $t -replace '(\r?\n\s*)MessagesModule,', '$1MessagesModule,$1SchoolSettingsModule,'
    [System.IO.File]::WriteAllText($p, $t, $Utf8)
    Write-Host '  ~ backend\src\app.module.ts'
}
Write-Host 'Backend Lot 1 ecrit. Le serveur en mode watch redemarre tout seul.' -ForegroundColor Green