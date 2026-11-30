import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { PaymentMethod, Role } from '@prisma/client';
import { Response } from 'express';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { PaymentsService } from './payments.service';

export class CreatePaymentDto {
  @IsUUID() studentId: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() amount: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() note?: string;
}
export class UpdatePaymentDto {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() amount?: number;
  @IsOptional() @IsEnum(PaymentMethod) method?: PaymentMethod;
  @IsOptional() @IsString() note?: string;
}
export class FeeDto {
  @IsString() @IsNotEmpty() schoolYear: string;
  @IsString() @IsNotEmpty() level: string;
  @IsString() @IsNotEmpty() label: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() amount: number;
}
export class UpdateFeeDto extends PartialType(FeeDto) {}
class ListPaymentsQuery {
  @IsOptional() @IsUUID() studentId?: string;
}

const FINANCE = [Role.ADMIN, Role.ACCOUNTANT];

@Controller()
export class PaymentsController {
  constructor(private p: PaymentsService) {}

  @Get('payments') list(@CurrentUser() u: AuthUser, @Query() q: ListPaymentsQuery) { return this.p.list(u, q.studentId); }
  @Roles(...FINANCE) @Post('payments') create(@CurrentUser() u: AuthUser, @Body() dto: CreatePaymentDto) { return this.p.create(u, dto); }
  @Roles(...FINANCE) @Patch('payments/:id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePaymentDto) { return this.p.update(u, id, dto); }
  @Roles(Role.ADMIN) @Delete('payments/:id') remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.p.remove(u, id); }

  @Get('payments/:id/receipt')
  async receipt(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buf, receiptNumber } = await this.p.receiptPdf(u, id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="recu-${receiptNumber}.pdf"` }).send(buf);
  }

  @Get('students/:id/balance')
  balance(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query('year') year?: string) { return this.p.balanceFor(u, id, year); }

  @Roles(...FINANCE) @Get('fees') fees(@Query('year') year?: string) { return this.p.fees(year); }
  @Roles(...FINANCE) @Post('fees') createFee(@CurrentUser() u: AuthUser, @Body() dto: FeeDto) { return this.p.createFee(u, dto); }
  @Roles(...FINANCE) @Patch('fees/:id') updateFee(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFeeDto) { return this.p.updateFee(u, id, dto); }
  @Roles(Role.ADMIN) @Delete('fees/:id') removeFee(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.p.removeFee(u, id); }
}
