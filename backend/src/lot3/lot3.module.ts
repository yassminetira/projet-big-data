import { Module } from '@nestjs/common';
import { CalendarModule } from '../calendar/calendar.module';
import { HomeworkModule } from '../homework/homework.module';

@Module({ imports: [HomeworkModule, CalendarModule] })
export class Lot3Module {}
