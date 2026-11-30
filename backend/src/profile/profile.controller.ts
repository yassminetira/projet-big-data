import { BadRequestException, Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { runAsSystem } from '../common/tenant-context';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';

const PROFILE = {
  id: true, email: true, firstName: true, lastName: true, role: true, avatar: true, phone: true,
  createdAt: true, school: { select: { name: true } },
} as const;

class UpdateProfileDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @Matches(/^[0-9+() .-]{0,30}$/, { message: 'Numéro de téléphone invalide' }) phone?: string;
  /** Image en base64 (data URL). null = retirer la photo. */
  @IsOptional() @IsString() @MaxLength(150000)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{20,}$/, { message: 'Photo invalide (JPG, PNG ou WebP)' })
  avatar?: string | null;
}

class ChangePasswordDto {
  @IsString() @IsNotEmpty() currentPassword: string;
  @IsString() @MinLength(8) @MaxLength(72) newPassword: string;
}

/** Profil de l'utilisateur connecté : l'identité vient toujours du jeton, jamais de l'URL. */
@Controller('profile')
export class ProfileController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get()
  get(@CurrentUser() u: AuthUser) {
    return runAsSystem(() => this.prisma.db.user.findUniqueOrThrow({ where: { id: u.sub }, select: PROFILE }));
  }

  @Patch()
  async update(@CurrentUser() u: AuthUser, @Body() dto: UpdateProfileDto) {
    const data: Record<string, unknown> = {};
    for (const k of ['firstName', 'lastName', 'phone', 'avatar'] as const) {
      if (dto[k] !== undefined) data[k] = dto[k] === '' ? null : dto[k];
    }
    const after = await runAsSystem(() => this.prisma.db.user.update({ where: { id: u.sub }, data, select: PROFILE }));
    await runAsSystem(() => this.audit.log(u, 'PROFILE_UPDATE', 'User', u.sub, null, { fields: Object.keys(data) }));
    return after;
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password')
  async password(@CurrentUser() u: AuthUser, @Body() dto: ChangePasswordDto) {
    const user = await runAsSystem(() => this.prisma.db.user.findUniqueOrThrow({ where: { id: u.sub }, select: { passwordHash: true } }));
    // 400 (et non 401) : un 401 deconnecterait l'utilisateur dans le front.
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) throw new BadRequestException('Mot de passe actuel incorrect');
    if (dto.newPassword === dto.currentPassword) throw new BadRequestException('Le nouveau mot de passe doit être différent');
    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await runAsSystem(() => this.prisma.db.user.update({ where: { id: u.sub }, data: { passwordHash } }));
    await runAsSystem(() => this.audit.log(u, 'PASSWORD_CHANGE', 'User', u.sub));
    return { changed: true };
  }
}
