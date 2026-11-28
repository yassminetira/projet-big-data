import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ArrayMinSize, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { MessagesService } from './messages.service';

export class SaveMessageDto {
  @IsArray() @ArrayMinSize(1) @IsUUID('all', { each: true }) recipientIds: string[];
  @IsString() @IsNotEmpty() @MaxLength(200) subject: string;
  @IsString() @IsNotEmpty() @MaxLength(10000) body: string;
  @IsOptional() @IsBoolean() draft?: boolean;
}

@Controller('messages')
export class MessagesController {
  constructor(private m: MessagesService) {}

  @Get('inbox') inbox(@CurrentUser() u: AuthUser) { return this.m.inbox(u); }
  @Get('sent') sent(@CurrentUser() u: AuthUser) { return this.m.sent(u); }
  @Get('drafts') drafts(@CurrentUser() u: AuthUser) { return this.m.drafts(u); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: SaveMessageDto) { return this.m.create(u, dto); }
  @Get(':id') one(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.m.findOne(u, id); }
  @Patch(':id/draft') updateDraft(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveMessageDto) { return this.m.updateDraft(u, id, dto); }
  @Post(':id/send') send(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.m.sendDraft(u, id); }
  @Delete(':id/draft') removeDraft(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.m.removeDraft(u, id); }
  @Delete(':id') hide(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.m.hide(u, id); }
}
