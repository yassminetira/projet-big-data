import { Module } from '@nestjs/common';
import { StudentsModule } from '../students/students.module';
import { GradesController } from './grades.controller';
import { GradesService } from './grades.service';

@Module({ imports: [StudentsModule], controllers: [GradesController], providers: [GradesService] })
export class GradesModule {}
