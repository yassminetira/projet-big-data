import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Role } from '@prisma/client';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { AcademicService } from './academic.service';

export class ClassDto {
  @IsString() @IsNotEmpty() level: string;
  @IsString() @IsNotEmpty() section: string;
  @IsInt() @Min(1) capacity: number;
  @IsString() @IsNotEmpty() schoolYear: string;
  @IsOptional() @IsUUID() titularId?: string;
}
export class UpdateClassDto extends PartialType(ClassDto) {}
export class SubjectDto {
  @IsString() @IsNotEmpty() name: string;
  @IsNumber() @Min(0.1) coefficient: number;
  @IsString() @IsNotEmpty() level: string;
}
export class UpdateSubjectDto extends PartialType(SubjectDto) {}
export class AssignDto {
  @IsUUID() teacherId: string;
  @IsUUID() subjectId: string;
}

const STAFF = [Role.ADMIN, Role.TEACHER, Role.ACCOUNTANT];

@Controller()
export class AcademicController {
  constructor(private s: AcademicService) {}

  @Roles(...STAFF) @Get('classes') classes(@CurrentUser() u: AuthUser) { return this.s.classes(u); }
  @Roles(Role.ADMIN) @Post('classes') createClass(@CurrentUser() u: AuthUser, @Body() dto: ClassDto) { return this.s.createClass(u, dto); }
  @Roles(Role.ADMIN) @Patch('classes/:id') updateClass(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateClassDto) { return this.s.updateClass(u, id, dto); }
  @Roles(Role.ADMIN) @Delete('classes/:id') removeClass(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.removeClass(u, id); }

  @Roles(...STAFF) @Get('subjects') subjects() { return this.s.subjects(); }
  @Roles(Role.ADMIN) @Post('subjects') createSubject(@CurrentUser() u: AuthUser, @Body() dto: SubjectDto) { return this.s.createSubject(u, dto); }
  @Roles(Role.ADMIN) @Patch('subjects/:id') updateSubject(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSubjectDto) { return this.s.updateSubject(u, id, dto); }
  @Roles(Role.ADMIN) @Delete('subjects/:id') removeSubject(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.removeSubject(u, id); }

  @Roles(Role.ADMIN, Role.TEACHER) @Get('classes/:id/assignments') assignments(@Param('id', ParseUUIDPipe) id: string) { return this.s.assignments(id); }
  @Roles(Role.ADMIN) @Post('classes/:id/assignments') assign(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignDto) { return this.s.assign(u, id, dto); }
  @Roles(Role.ADMIN) @Delete('assignments/:id') removeAssignment(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.removeAssignment(u, id); }
}
