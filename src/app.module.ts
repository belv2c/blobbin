import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatasetsModule } from './modules/datasets/datasets.module';
import { DatasetService } from './services/dataset.service';
import { ExampleDatasetProcessor } from './processors/example-dataset.processor';
import { AnalyticsDatasetProcessor } from './processors/analytics-dataset.processor';
import { S3Service } from './services/s3.service';
import { SchedulerService } from './services/scheduler.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    DatasetsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    ExampleDatasetProcessor,
    AnalyticsDatasetProcessor,
    S3Service,
    SchedulerService,
  ],
})
export class AppModule implements OnModuleInit {
  constructor(
    private readonly datasetService: DatasetService,
    private readonly exampleProcessor: ExampleDatasetProcessor,
    private readonly analyticsProcessor: AnalyticsDatasetProcessor,
  ) {}

  onModuleInit() {
    // Register dataset processors
    this.datasetService.registerProcessor(this.exampleProcessor);
    this.datasetService.registerProcessor(this.analyticsProcessor);
  }
}
