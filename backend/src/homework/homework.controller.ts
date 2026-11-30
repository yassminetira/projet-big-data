import {
  BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Injectable, NotFoundException,
  Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { OmitType, PartialType } from '@nestjs/mapped-types';
import { AttachmentKind, Role } from '@prisma/client';
import { Response } from 'express';
import { IsDateString, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';
import { NotificationsService } from '../notifications/notifications.controller';
import { StudentsService } from '../students/students.service';
import { StorageService } from './storage.service';
import { TZ, classRecipients, homeworkScope } from './scope';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_SUB_FILES = 5;
const MAX_HW_FILES = 10;
const MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain; charset=utf-8',
};
const UPLOAD = { limits: { fileSize: MAX_BYTES, files: 1 } };

interface Upload { originalname: string; mimetype: string; size: number; buffer: Buffer }

const FILE_SEL = { id: true, name: true, size: true, mime: true } as const;
const INC = {
  class: { select: { id: true, level: true, section: true } },
  subject: { select: { id: true, name: true } },
  teacher: { select: { id: true, firstName: true, lastName: true } },
  attachments: { orderBy: { createdAt: 'asc' }, select: { id: true, kind: true, name: true, size: true, mime: true } },
  _count: { select: { submissions: true, seen: true } },
} as const;

/** Verifie que le contenu correspond a l'extension annoncee (pas seulement le nom). */
function sniff(buf: Buffer, ext: string): boolean {
  const hex = (h: string) => buf.subarray(0, h.length / 2).toString('hex') === h;
  switch (ext) {
    case 'pdf': return buf.subarray(0, 5).toString('latin1') === '%PDF-';
    case 'png': return hex('89504e470d0a1a0a');
    case 'jpg': case 'jpeg': return hex('ffd8ff');
    case 'webp': return buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
    case 'docx': case 'xlsx': case 'pptx': return hex('504b0304');
    case 'doc': case 'xls': case 'ppt': return hex('d0cf11e0a1b11ae1');
    case 'txt': return !buf.includes(0);
    default: return false;
  }
}

const cleanName = (raw: string) => {
  let n = raw;
  // multer decode parfois les noms UTF-8 en latin1 : on repare seulement si le resultat est valide.
  if (/[\u0080-\u00ff]/.test(raw) && !/[^\u0000-\u00ff]/.test(raw)) {
    const u = Buffer.from(raw, 'latin1').toString('utf8');
    if (!u.includes('\uFFFD')) n = u;
  }
  n = n.replace(/[\\/\u0000-\u001f"]/g, '_').trim();
  return (n || 'fichier').slice(0, 150);
};

const statusOf = (due: Date, sub: { gradedAt: Date | null; isLate: boolean } | null) =>
  sub ? (sub.gradedAt ? 'GRADED' : sub.isLate ? 'LATE' : 'SUBMITTED') : (Date.now() > new Date(due).getTime() ? 'MISSING' : 'TODO');

export class HomeworkDto {
  @IsUUID() classId: string;
  @IsUUID() subjectId: string;
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsString() @IsNotEmpty() @MaxLength(10000) description: string;
  @IsDateString() dueDate: string;
  @IsOptional() @IsNumber() @IsPositive() maxScore?: number;
}
class UpdateHomeworkDto extends PartialType(OmitType(HomeworkDto, ['classId', 'subjectId'] as const)) {}
class ListQuery {
  @IsOptional() @IsUUID() classId?: string;
  @IsOptional() @Matches(/^\d{4}-\d{4}$/) year?: string;
}
class GradeDto {
  @IsNumber() @Min(0) score: number;
  @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

@Injectable()
export class HomeworkService {
  constructor(
    private prisma: PrismaService, private audit: AuditService, private students: StudentsService,
    private notif: NotificationsService, private storage: StorageService,
  ) {}
  private get db() { return this.prisma.db; }
  private fr(d: Date) { return d.toLocaleString('fr-FR', { timeZone: TZ, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); }

  private async getManaged(u: AuthUser, id: string) {
    const hw = await this.db.homework.findFirst({ where: { id, ...(u.role === 'TEACHER' ? { teacherId: u.sub } : {}) } });
    if (!hw) throw new NotFoundException('Devoir introuvable');
    return hw;
  }

  private async saveFile(u: AuthUser, file?: Upload) {
    if (!file?.buffer?.length) throw new BadRequestException('Aucun fichier reçu');
    const name = cleanName(file.originalname);
    const ext = (name.split('.').pop() ?? '').toLowerCase();
    if (!MIME[ext]) throw new BadRequestException('Type de fichier non autorisé (PDF, images, Word, Excel, PowerPoint ou texte)');
    if (!sniff(file.buffer, ext)) throw new BadRequestException('Le contenu du fichier ne correspond pas à son extension');
    const key = await this.storage.save(u.schoolId!, file.buffer);
    return { name, mime: MIME[ext], size: file.size, key };
  }
  private async createAttachment(data: any) {
    try {
      return await this.db.attachment.create({ data, select: { id: true, kind: true, name: true, size: true, mime: true } });
    } catch (e) { await this.storage.remove(data.key); throw e; }
  }

  private base(r: any, correctionVisible: boolean) {
    return {
      id: r.id, title: r.title, description: r.description, dueDate: r.dueDate, maxScore: r.maxScore, schoolYear: r.schoolYear,
      createdAt: r.createdAt, classId: r.classId, subjectId: r.subjectId, class: r.class, subject: r.subject, teacher: r.teacher,
      correctionVisible,
      attachments: r.attachments.filter((a: any) => a.kind === 'HOMEWORK' || correctionVisible),
    };
  }

  private async decorate(u: AuthUser, rows: any[]) {
    const ids = rows.map((r) => r.id);
    const now = Date.now();
    if (u.role === 'STUDENT' || u.role === 'PARENT') {
      const mine: any[] = await this.db.student.findMany({
        where: this.students.visibleWhere(u), select: { id: true, firstName: true, lastName: true, classId: true },
      });
      const subs: any[] = ids.length
        ? await this.db.submission.findMany({
            where: { homeworkId: { in: ids }, studentId: { in: mine.map((s) => s.id) } },
            include: { attachments: { select: FILE_SEL } },
          })
        : [];
      const seen: any[] = u.role === 'PARENT' && ids.length
        ? await this.db.homeworkSeen.findMany({ where: { parentId: u.sub, homeworkId: { in: ids } }, select: { homeworkId: true } })
        : [];
      const seenSet = new Set(seen.map((s) => s.homeworkId));
      return rows.map((r) => ({
        ...this.base(r, now > new Date(r.dueDate).getTime()),
        seen: seenSet.has(r.id),
        children: mine.filter((s) => s.classId === r.classId).map((s) => {
          const sub = subs.find((x) => x.homeworkId === r.id && x.studentId === s.id) ?? null;
          return {
            studentId: s.id, firstName: s.firstName, lastName: s.lastName, status: statusOf(r.dueDate, sub),
            submission: sub && {
              id: sub.id, submittedAt: sub.submittedAt, isLate: sub.isLate, gradedAt: sub.gradedAt,
              score: sub.gradedAt ? sub.score : null, comment: sub.gradedAt ? sub.teacherComment : null, files: sub.attachments,
            },
          };
        }),
      }));
    }
    const classIds = [...new Set(rows.map((r) => r.classId))];
    const studs: any[] = classIds.length
      ? await this.db.student.findMany({ where: { classId: { in: classIds }, deletedAt: null }, select: { classId: true } })
      : [];
    return rows.map((r) => ({
      ...this.base(r, true),
      submissionCount: r._count.submissions, seenCount: r._count.seen,
      classSize: studs.filter((s) => s.classId === r.classId).length,
    }));
  }

  async list(u: AuthUser, q: ListQuery) {
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    const rows: any[] = await this.db.homework.findMany({
      where: { schoolYear: q.year ?? school.currentYear, ...(q.classId ? { classId: q.classId } : {}), ...homeworkScope(u) },
      include: INC, orderBy: { dueDate: 'desc' }, take: 300,
    });
    return this.decorate(u, rows);
  }

  async one(u: AuthUser, id: string) {
    const row: any = await this.db.homework.findFirst({ where: { id, ...homeworkScope(u) }, include: INC });
    if (!row) throw new NotFoundException('Devoir introuvable');
    return (await this.decorate(u, [row]))[0];
  }

  async create(u: AuthUser, dto: HomeworkDto) {
    const [cls, subject] = await Promise.all([
      this.db.schoolClass.findFirst({ where: { id: dto.classId } }),
      this.db.subject.findFirst({ where: { id: dto.subjectId } }),
    ]);
    if (!cls || !subject) throw new BadRequestException('Classe ou matière invalide');
    if (u.role === 'TEACHER' && !(await this.db.teacherAssignment.count({ where: { teacherId: u.sub, classId: dto.classId, subjectId: dto.subjectId } })))
      throw new ForbiddenException("Vous n'enseignez pas cette matière dans cette classe");
    const due = new Date(dto.dueDate);
    if (due.getTime() < Date.now()) throw new BadRequestException('La date de remise doit être dans le futur');
    const school = await this.db.school.findUniqueOrThrow({ where: { id: u.schoolId! } });
    const h = await this.db.homework.create({
      data: {
        schoolId: u.schoolId!, classId: dto.classId, subjectId: dto.subjectId, teacherId: u.sub, title: dto.title.trim(),
        description: dto.description, dueDate: due, maxScore: dto.maxScore ?? 20, schoolYear: school.currentYear,
      },
    });
    await this.notif.notify(u.schoolId!, await classRecipients(this.db, dto.classId), {
      type: 'HOMEWORK', title: `Nouveau devoir : ${h.title}`, body: `${subject.name} - à rendre le ${this.fr(due)}`, link: '/homework',
    });
    await this.audit.log(u, 'CREATE', 'Homework', h.id, null, { title: h.title, classId: h.classId });
    return h;
  }

  async update(u: AuthUser, id: string, dto: UpdateHomeworkDto) {
    const before = await this.getManaged(u, id);
    if (dto.maxScore !== undefined && (await this.db.submission.count({ where: { homeworkId: id, score: { gt: dto.maxScore } } })))
      throw new BadRequestException('Certaines notes dépassent le nouveau barème');
    const after = await this.db.homework.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.dueDate ? { dueDate: new Date(dto.dueDate) } : {}),
        ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
      },
    });
    await this.audit.log(u, 'UPDATE', 'Homework', id, before, after);
    return after;
  }

  async remove(u: AuthUser, id: string, force: boolean) {
    const before = await this.getManaged(u, id);
    const n = await this.db.submission.count({ where: { homeworkId: id } });
    if (n && !force) throw new ConflictException(`${n} travail(aux) déjà déposé(s) : confirmez la suppression`);
    const files: any[] = await this.db.attachment.findMany({
      where: { OR: [{ homeworkId: id }, { submission: { homeworkId: id } }] }, select: { key: true },
    });
    await this.db.homework.delete({ where: { id } });
    await Promise.all(files.map((f) => this.storage.remove(f.key)));
    await this.audit.log(u, 'DELETE', 'Homework', id, before, { submissions: n });
    return { deleted: true };
  }

  // ---- Pieces jointes de l'enseignant (consignes et corrige)
  async addAttachment(u: AuthUser, id: string, kind: string, file?: Upload) {
    if (kind !== 'HOMEWORK' && kind !== 'CORRECTION') throw new BadRequestException('Type de pièce jointe invalide');
    const hw = await this.getManaged(u, id);
    if ((await this.db.attachment.count({ where: { homeworkId: id, kind: kind as AttachmentKind } })) >= MAX_HW_FILES)
      throw new BadRequestException(`${MAX_HW_FILES} fichiers maximum`);
    const saved = await this.saveFile(u, file);
    const a = await this.createAttachment({ schoolId: u.schoolId!, kind: kind as AttachmentKind, homeworkId: id, uploadedById: u.sub, ...saved });
    if (kind === 'CORRECTION') {
      const visible = Date.now() > hw.dueDate.getTime();
      await this.notif.notify(u.schoolId!, await classRecipients(this.db, hw.classId), {
        type: 'CORRECTION', title: `Corrigé disponible : ${hw.title}`,
        body: visible ? undefined : `Visible à partir du ${this.fr(hw.dueDate)}`, link: '/homework',
      });
    }
    await this.audit.log(u, 'ATTACH', 'Homework', id, null, { name: saved.name, kind });
    return a;
  }

  async removeAttachment(u: AuthUser, id: string, fileId: string) {
    await this.getManaged(u, id);
    const f = await this.db.attachment.findFirst({ where: { id: fileId, homeworkId: id } });
    if (!f) throw new NotFoundException('Fichier introuvable');
    await this.db.attachment.delete({ where: { id: f.id } });
    await this.storage.remove(f.key);
    await this.audit.log(u, 'DETACH', 'Homework', id, { name: f.name }, null);
    return { deleted: true };
  }

  // ---- Depots (cote enseignant)
  async submissions(u: AuthUser, id: string) {
    const hw = await this.getManaged(u, id);
    const [students, subs]: any[] = await Promise.all([
      this.db.student.findMany({
        where: { classId: hw.classId, deletedAt: null },
        select: { id: true, firstName: true, lastName: true, matricule: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      this.db.submission.findMany({ where: { homeworkId: id }, include: { attachments: { select: FILE_SEL } } }),
    ]);
    return {
      homework: { id: hw.id, title: hw.title, maxScore: hw.maxScore, dueDate: hw.dueDate },
      rows: students.map((s: any) => {
        const sub = subs.find((x: any) => x.studentId === s.id) ?? null;
        return {
          studentId: s.id, firstName: s.firstName, lastName: s.lastName, matricule: s.matricule, status: statusOf(hw.dueDate, sub),
          submission: sub && { id: sub.id, submittedAt: sub.submittedAt, isLate: sub.isLate, score: sub.score, comment: sub.teacherComment, gradedAt: sub.gradedAt, files: sub.attachments },
        };
      }),
    };
  }

  async grade(u: AuthUser, id: string, studentId: string, dto: GradeDto) {
    const hw = await this.getManaged(u, id);
    if (dto.score > hw.maxScore) throw new BadRequestException(`La note ne peut pas dépasser ${hw.maxScore}`);
    const sub: any = await this.db.submission.findFirst({
      where: { homeworkId: id, studentId },
      include: { student: { select: { firstName: true, lastName: true, userId: true, parents: { select: { parentId: true } } } } },
    });
    if (!sub) throw new NotFoundException("Cet élève n'a rien déposé");
    const after = await this.db.submission.update({
      where: { id: sub.id }, data: { score: dto.score, teacherComment: dto.comment?.trim() || null, gradedAt: new Date() },
    });
    const to = [sub.student.userId, ...sub.student.parents.map((p: any) => p.parentId)].filter(Boolean) as string[];
    await this.notif.notify(u.schoolId!, to, {
      type: 'GRADE', title: `Note publiée : ${hw.title}`, body: `${sub.student.firstName} ${sub.student.lastName} : ${dto.score} / ${hw.maxScore}`, link: '/homework',
    });
    await this.audit.log(u, 'GRADE_HOMEWORK', 'Submission', sub.id, { score: sub.score }, { score: dto.score });
    return { score: after.score, gradedAt: after.gradedAt };
  }

  // ---- Depots (cote eleve)
  private async myStudent(u: AuthUser, classId: string) {
    const s = await this.db.student.findFirst({ where: { userId: u.sub, classId, deletedAt: null }, select: { id: true, firstName: true, lastName: true } });
    if (!s) throw new NotFoundException('Devoir introuvable');
    return s;
  }
  private async visibleHomework(u: AuthUser, id: string) {
    const hw = await this.db.homework.findFirst({ where: { id, ...homeworkScope(u) } });
    if (!hw) throw new NotFoundException('Devoir introuvable');
    return hw;
  }
  /** Modifiable tant que non note ; apres la date limite seulement si le depot est deja en retard. */
  private assertEditable(hw: { dueDate: Date }, sub: any) {
    if (sub?.gradedAt) throw new ConflictException('Ce travail a déjà été noté : il ne peut plus être modifié');
    if (sub && !sub.isLate && Date.now() > hw.dueDate.getTime()) throw new ConflictException('La date de remise est dépassée');
  }

  async addSubmissionFile(u: AuthUser, id: string, file?: Upload) {
    const hw = await this.visibleHomework(u, id);
    const stu = await this.myStudent(u, hw.classId);
    const sub: any = await this.db.submission.findFirst({ where: { homeworkId: id, studentId: stu.id }, include: { _count: { select: { attachments: true } } } });
    this.assertEditable(hw, sub);
    if ((sub?._count.attachments ?? 0) >= MAX_SUB_FILES) throw new BadRequestException(`${MAX_SUB_FILES} fichiers maximum par dépôt`);
    const saved = await this.saveFile(u, file);
    const s = await this.db.submission.upsert({
      where: { homeworkId_studentId: { homeworkId: id, studentId: stu.id } },
      update: { submittedAt: new Date() },
      create: { schoolId: u.schoolId!, homeworkId: id, studentId: stu.id, isLate: Date.now() > hw.dueDate.getTime() },
    });
    const a = await this.createAttachment({ schoolId: u.schoolId!, kind: 'SUBMISSION' as AttachmentKind, submissionId: s.id, uploadedById: u.sub, ...saved });
    if (!sub) {
      await this.notif.notify(u.schoolId!, [hw.teacherId], {
        type: 'SUBMISSION', title: `Travail déposé : ${hw.title}`, body: `${stu.firstName} ${stu.lastName}`, link: '/homework',
      });
    }
    return a;
  }

  async removeSubmissionFile(u: AuthUser, id: string, fileId: string) {
    const hw = await this.visibleHomework(u, id);
    const stu = await this.myStudent(u, hw.classId);
    const sub = await this.db.submission.findFirst({ where: { homeworkId: id, studentId: stu.id } });
    if (!sub) throw new NotFoundException('Aucun dépôt');
    this.assertEditable(hw, sub);
    const f = await this.db.attachment.findFirst({ where: { id: fileId, submissionId: sub.id } });
    if (!f) throw new NotFoundException('Fichier introuvable');
    await this.db.attachment.delete({ where: { id: f.id } });
    await this.storage.remove(f.key);
    if (!(await this.db.attachment.count({ where: { submissionId: sub.id } }))) await this.db.submission.delete({ where: { id: sub.id } });
    return { deleted: true };
  }

  async seen(u: AuthUser, id: string) {
    await this.visibleHomework(u, id);
    await this.db.homeworkSeen.upsert({
      where: { homeworkId_parentId: { homeworkId: id, parentId: u.sub } },
      update: {}, create: { schoolId: u.schoolId!, homeworkId: id, parentId: u.sub },
    });
    return { seen: true };
  }

  // ---- Telechargement (controle des droits)
  async file(u: AuthUser, id: string) {
    const f: any = await this.db.attachment.findFirst({
      where: { id },
      include: { submission: { select: { homeworkId: true, student: { select: { userId: true, parents: { select: { parentId: true } } } } } } },
    });
    if (!f) throw new NotFoundException('Fichier introuvable');
    const hw = await this.db.homework.findFirst({ where: { id: f.homeworkId ?? f.submission?.homeworkId, ...homeworkScope(u) } });
    if (!hw) throw new NotFoundException('Fichier introuvable');
    const staff = u.role === 'ADMIN' || u.role === 'TEACHER';
    if (f.kind === 'CORRECTION' && !staff && Date.now() < hw.dueDate.getTime()) throw new NotFoundException('Fichier introuvable');
    if (f.kind === 'SUBMISSION' && !staff) {
      const st = f.submission.student;
      if (st.userId !== u.sub && !st.parents.some((p: any) => p.parentId === u.sub)) throw new NotFoundException('Fichier introuvable');
    }
    let buf: Buffer;
    try { buf = await this.storage.read(f.key); } catch { throw new NotFoundException('Fichier introuvable'); }
    return { name: f.name as string, mime: f.mime as string, buf };
  }
}

@Controller('homeworks')
export class HomeworkController {
  constructor(private s: HomeworkService) {}

  @Roles(Role.ADMIN, Role.TEACHER, Role.PARENT, Role.STUDENT) @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: ListQuery) { return this.s.list(u, q); }
  @Roles(Role.ADMIN, Role.TEACHER) @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: HomeworkDto) { return this.s.create(u, dto); }
  @Roles(Role.ADMIN, Role.TEACHER, Role.PARENT, Role.STUDENT) @Get(':id')
  one(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.one(u, id); }
  @Roles(Role.ADMIN, Role.TEACHER) @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHomeworkDto) { return this.s.update(u, id, dto); }
  @Roles(Role.ADMIN, Role.TEACHER) @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query('force') force?: string) { return this.s.remove(u, id, force === 'true'); }

  @Roles(Role.ADMIN, Role.TEACHER) @Get(':id/submissions')
  submissions(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.submissions(u, id); }
  @Roles(Role.ADMIN, Role.TEACHER) @Put(':id/submissions/:studentId/grade')
  grade(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('studentId', ParseUUIDPipe) studentId: string, @Body() dto: GradeDto) {
    return this.s.grade(u, id, studentId, dto);
  }

  @Roles(Role.ADMIN, Role.TEACHER) @UseInterceptors(FileInterceptor('file', UPLOAD)) @Post(':id/attachments')
  addAttachment(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query('kind') kind: string, @UploadedFile() file: Upload) {
    return this.s.addAttachment(u, id, kind, file);
  }
  @Roles(Role.ADMIN, Role.TEACHER) @Delete(':id/attachments/:fileId')
  removeAttachment(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return this.s.removeAttachment(u, id, fileId);
  }

  @Roles(Role.STUDENT) @UseInterceptors(FileInterceptor('file', UPLOAD)) @Post(':id/submission/files')
  addSubmissionFile(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Upload) {
    return this.s.addSubmissionFile(u, id, file);
  }
  @Roles(Role.STUDENT) @Delete(':id/submission/files/:fileId')
  removeSubmissionFile(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return this.s.removeSubmissionFile(u, id, fileId);
  }

  @Roles(Role.PARENT) @Post(':id/seen')
  seen(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.seen(u, id); }
}

@Controller('files')
export class FilesController {
  constructor(private s: HomeworkService) {}

  @Roles(Role.ADMIN, Role.TEACHER, Role.PARENT, Role.STUDENT) @Get(':id')
  async file(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { name, mime, buf } = await this.s.file(u, id);
    res.set({
      'Content-Type': mime,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store',
    }).send(buf);
  }
}
