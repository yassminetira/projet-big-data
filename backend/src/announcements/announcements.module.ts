import { Module } from '@nestjs/common';
import { AnnouncementsController, AnnouncementsService } from './announcements.controller';

@Module({ controllers: [AnnouncementsController], providers: [AnnouncementsService] })
export class AnnouncementsModule {}
