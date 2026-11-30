import {
  BadRequestException, Body, Controller, Delete, Get, Injectable, NotFoundException,
  Param, ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';

class CreateUserDto {
  @IsEmail() email: string;
  @IsString() @MinLength(8) password: string;
  @IsString() @IsNotEmpty() firstName: string;
  @IsString() @IsNotEmpty() lastName: string;
  @IsIn(['ADMIN', 'TEACHER', 'PARENT', 'STUDENT', 'ACCOUNTANT']) role: Role;
}
class UpdateUserDto {
  @IsOptional() @IsString() @IsNotEmpty() firstName?: string;
  @IsOptional() @IsString() @IsNotEmpty() lastName?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() @MinLength(8) password?: string;
}
class ListUsersQuery {
  @IsOptional() @IsEnum(Role) role?: Role;
}

const SAFE = { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true, createdAt: true, avatar: true, phone: true } as const;

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  list(role?: Role) {
    return this.prisma.db.user.findMany({ where: role ? { role } : {}, select: SAFE, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] });
  }

  async create(u: AuthUser, dto: CreateUserDto) {
    const created = await this.prisma.db.user.create({
      data: {
        email: dto.email.toLowerCase(), passwordHash: await bcrypt.hash(dto.password, 12),
        firstName: dto.firstName, lastName: dto.lastName, role: dto.role, schoolId: u.schoolId,
      },
      select: SAFE,
    });
    await this.audit.log(u, 'CREATE', 'User', created.id, null, created);
    return created;
  }

  async update(u: AuthUser, id: string, dto: UpdateUserDto) {
    if (id === u.sub && dto.isActive === false) throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte');
    const before = await this.prisma.db.user.findFirst({ where: { id }, select: SAFE });
    if (!before) throw new NotFoundException('Utilisateur introuvable');
    const { password, ...rest } = dto;
    const after = await this.prisma.db.user.update({
      where: { id },
      data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}) },
      select: SAFE,
    });
    await this.audit.log(u, 'UPDATE', 'User', id, before, after);
    return after;
  }
}

@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private s: UsersService) {}

  @Get() list(@Query() q: ListUsersQuery) { return this.s.list(q.role); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreateUserDto) { return this.s.create(u, dto); }
  @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) { return this.s.update(u, id, dto); }
  /** Suppression = désactivation (historique conservé). */
  @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.update(u, id, { isActive: false }); }
}
