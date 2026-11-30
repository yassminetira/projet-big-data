import { Module } from '@nestjs/common';
import { CalendarController, CalendarService, EventsController } from './calendar.controller';

@Module({ controllers: [CalendarController, EventsController], providers: [CalendarService] })
export class CalendarModule {}
