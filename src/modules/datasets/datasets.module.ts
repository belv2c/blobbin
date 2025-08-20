import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { DatasetsController } from './datasets.controller';
import { DatasetService } from '../../services/dataset.service';
import { ManifestService } from '../../services/manifest.service';
import { SchedulerService } from '../../services/scheduler.service';
import { S3Service } from '../../services/s3.service';

@Module({
  imports: [
    ConfigModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [DatasetsController],
  providers: [
    DatasetService,
    ManifestService,
    SchedulerService,
    S3Service,
  ],
  exports: [
    DatasetService,
    ManifestService,
    SchedulerService,
    S3Service,
  ],
})
export class DatasetsModule {}
