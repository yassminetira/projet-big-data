import { Module } from '@nestjs/common';
import { TimetableController, TimetableService } from './timetable.controller';

@Module({ controllers: [TimetableController], providers: [TimetableService] })
export class TimetableModule {}
