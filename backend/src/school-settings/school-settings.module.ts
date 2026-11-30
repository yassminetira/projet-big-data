import { Module } from '@nestjs/common';
import { DirectoryController, EvaluationsPatchController, SchoolSettingsController } from './school-settings.controller';

@Module({ controllers: [SchoolSettingsController, DirectoryController, EvaluationsPatchController] })
export class SchoolSettingsModule {}
