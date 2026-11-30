import { Module } from '@nestjs/common';
import { AbsencesModule } from '../absences/absences.module';
import { AnnouncementsModule } from '../announcements/announcements.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RoomsModule } from '../rooms/rooms.module';
import { TimetableModule } from '../timetable/timetable.module';

@Module({ imports: [NotificationsModule, RoomsModule, TimetableModule, AbsencesModule, AnnouncementsModule] })
export class Lot2Module {}
