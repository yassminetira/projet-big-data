import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Role } from '@prisma/client';
import { IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { StudentsService } from './students.service';

export class CreateStudentDto {
  @IsString() @IsNotEmpty() matricule: string;
  @IsString() @IsNotEmpty() firstName: string;
  @IsString() @IsNotEmpty() lastName: string;
  @IsDateString() birthDate: string;
  @IsOptional() @IsString() gender?: string;
  @IsOptional() @IsString() medicalNotes?: string;
  @IsOptional() @IsString() @MaxLength(150000) @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{20,}$/) photo?: string | null;
  @IsString() @IsNotEmpty() entryYear: string;
  @IsOptional() @IsUUID() classId?: string;
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) parentIds?: string[];
}
export class UpdateStudentDto extends PartialType(CreateStudentDto) {}
export class ListStudentsQuery {
  @IsOptional() @IsUUID() classId?: string;
  @IsOptional() @IsString() search?: string;
}

@Controller('students')
export class StudentsController {
  constructor(private s: StudentsService) {}

  @Get() list(@CurrentUser() u: AuthUser, @Query() q: ListStudentsQuery) { return this.s.findAll(u, q); }
  @Get(':id') one(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.getVisible(u, id); }
  @Roles(Role.ADMIN) @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreateStudentDto) { return this.s.create(u, dto); }
  @Roles(Role.ADMIN) @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStudentDto) { return this.s.update(u, id, dto); }
  @Roles(Role.ADMIN) @Delete(':id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.remove(u, id); }
}
