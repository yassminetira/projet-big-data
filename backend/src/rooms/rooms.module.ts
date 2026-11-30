import { Module } from '@nestjs/common';
import { RoomsController, RoomsService } from './rooms.controller';

@Module({ controllers: [RoomsController], providers: [RoomsService] })
export class RoomsModule {}
