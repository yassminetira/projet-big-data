import { Module } from '@nestjs/common';
import { StudentsModule } from '../students/students.module';
import { AbsencesController, AbsencesService } from './absences.controller';

@Module({ imports: [StudentsModule], controllers: [AbsencesController], providers: [AbsencesService] })
export class AbsencesModule {}
