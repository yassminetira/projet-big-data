import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Role, SchoolStatus } from '@prisma/client';
import { IsDateString, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { Roles } from '../common/decorators';
import { SchoolsService } from './schools.service';

export class CreateSchoolDto {
  @IsString() @MinLength(2) name: string;
  @Matches(/^[a-z0-9-]+$/) slug: string;
  @IsOptional() @IsString() currentYear?: string;
  @IsEmail() adminEmail: string;
  @IsString() @MinLength(10) adminPassword: string;
  @IsString() @IsNotEmpty() adminFirstName: string;
  @IsString() @IsNotEmpty() adminLastName: string;
}

export class UpdateSchoolDto {
  @IsOptional() @IsEnum(SchoolStatus) status?: SchoolStatus;
  @IsOptional() @IsString() plan?: string;
  @IsOptional() @IsDateString() subscriptionEnd?: string;
}

@Roles(Role.SUPER_ADMIN)
@Controller('schools')
export class SchoolsController {
  constructor(private s: SchoolsService) {}

  @Get() list() { return this.s.list(); }
  @Post() create(@Body() dto: CreateSchoolDto) { return this.s.create(dto); }
  @Patch(':id') update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSchoolDto) { return this.s.update(id, dto); }
}
