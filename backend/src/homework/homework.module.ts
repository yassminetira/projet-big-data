import { Module } from '@nestjs/common';
import { StudentsModule } from '../students/students.module';
import { FilesController, HomeworkController, HomeworkService } from './homework.controller';
import { StorageService } from './storage.service';

@Module({
  imports: [StudentsModule],
  controllers: [HomeworkController, FilesController],
  providers: [HomeworkService, StorageService],
})
export class HomeworkModule {}
