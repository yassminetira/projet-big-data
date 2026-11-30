import { Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Role } from '@prisma/client';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AuditService } from '../core/audit.service';
import { PrismaService } from '../core/prisma.service';

export class RoomDto {
  @IsString() @IsNotEmpty() @MaxLength(60) name: string;
  @IsInt() @Min(1) @Max(500) capacity: number;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
}
class UpdateRoomDto extends PartialType(RoomDto) {}

@Injectable()
export class RoomsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private get db() { return this.prisma.db; }

  list() {
    return this.db.room.findMany({ include: { _count: { select: { slots: true } } }, orderBy: { name: 'asc' } });
  }
  private async one(id: string) {
    const r = await this.db.room.findFirst({ where: { id } });
    if (!r) throw new NotFoundException('Salle introuvable');
    return r;
  }
  async create(u: AuthUser, dto: RoomDto) {
    const r = await this.db.room.create({ data: { schoolId: u.schoolId!, name: dto.name.trim(), capacity: dto.capacity, isAvailable: dto.isAvailable ?? true } });
    await this.audit.log(u, 'CREATE', 'Room', r.id, null, r);
    return r;
  }
  async update(u: AuthUser, id: string, dto: UpdateRoomDto) {
    const before = await this.one(id);
    const after = await this.db.room.update({ where: { id }, data: { ...dto, ...(dto.name ? { name: dto.name.trim() } : {}) } });
    await this.audit.log(u, 'UPDATE', 'Room', id, before, after);
    return after;
  }
  async remove(u: AuthUser, id: string) {
    const before = await this.one(id);
    const n = await this.db.timetableSlot.count({ where: { roomId: id } });
    if (n) throw new ConflictException(`Salle utilisée par ${n} cours : modifiez l'emploi du temps d'abord`);
    await this.db.room.delete({ where: { id } });
    await this.audit.log(u, 'DELETE', 'Room', id, before, null);
    return { deleted: true };
  }
}

@Roles(Role.ADMIN)
@Controller('rooms')
export class RoomsController {
  constructor(private s: RoomsService) {}

  @Get() list() { return this.s.list(); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: RoomDto) { return this.s.create(u, dto); }
  @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomDto) { return this.s.update(u, id, dto); }
  @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.remove(u, id); }
}
