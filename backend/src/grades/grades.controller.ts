import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import { Type } from 'class-transformer';
import { EvalKind, Role } from '@prisma/client';
import { Response } from 'express';
import { ArrayMinSize, IsArray, IsDateString, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { GradesService } from './grades.service';

export class EvalDto {
  @IsUUID() classId: string;
  @IsUUID() subjectId: string;
  @IsString() @IsNotEmpty() title: string;
  @IsDateString() date: string;
  @IsInt() @Min(1) @Max(3) term: number;
  @IsOptional() @IsNumber() @IsPositive() maxScore?: number;
  @IsOptional() @IsEnum(EvalKind) kind?: EvalKind;
  @IsString() @IsNotEmpty() schoolYear: string;
}
export class ListEvalQuery {
  @IsOptional() @IsUUID() classId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(3) term?: number;
}
class GradeItem {
  @IsUUID() studentId: string;
  @IsNumber() @Min(0) score: number;
  @IsOptional() @IsString() comment?: string;
}
export class SaveGradesDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => GradeItem) grades: GradeItem[];
}
class BulletinQuery {
  @Type(() => Number) @IsInt() @Min(1) @Max(3) term: number;
  @IsString() @IsNotEmpty() year: string;
}

const TEACHING = [Role.ADMIN, Role.TEACHER];

@Controller()
export class GradesController {
  constructor(private g: GradesService) {}

  @Roles(...TEACHING) @Post('evaluations') createEval(@CurrentUser() u: AuthUser, @Body() dto: EvalDto) { return this.g.createEval(u, dto); }
  @Roles(...TEACHING) @Get('evaluations') listEval(@CurrentUser() u: AuthUser, @Query() q: ListEvalQuery) { return this.g.listEval(u, q); }
  @Roles(...TEACHING) @Get('evaluations/:id/grades') grades(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.g.gradesOf(u, id); }
  @Roles(...TEACHING) @Put('evaluations/:id/grades') save(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveGradesDto) { return this.g.saveGrades(u, id, dto); }
  @Roles(...TEACHING) @Delete('evaluations/:id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.g.removeEval(u, id); }

  @Get('students/:id/bulletin')
  bulletin(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: BulletinQuery) {
    return this.g.bulletin(u, id, q.term, q.year);
  }

  @Get('students/:id/bulletin.pdf')
  async bulletinPdf(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: BulletinQuery, @Res() res: Response) {
    const buf = await this.g.bulletinPdf(u, id, q.term, q.year);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="bulletin-${id}-T${q.term}.pdf"` }).send(buf);
  }
}
