import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { DatasetService } from './dataset.service';
import { ManifestService } from './manifest.service';

@Injectable()
export class SchedulerService implements OnModuleInit {
  private readonly logger = new Logger(SchedulerService.name);
  private isProcessing = false;
  private lastRunTime: Date | null = null;
  private lastRunStatus: 'success' | 'failed' | 'running' = 'success';
  private lastRunResults: any[] = [];

  constructor(
    private readonly datasetService: DatasetService,
    private readonly manifestService: ManifestService,
    private readonly configService: ConfigService,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {}

  onModuleInit() {
    this.logger.log('Scheduler service initialized');

    const cronExpression = this.configService.get<string>(
      'DATASET_CRON_SCHEDULE',
      CronExpression.EVERY_WEEK,
    );
    this.logger.log(
      `Dataset processing scheduled with cron: ${cronExpression}`,
    );

    const autoProcess = this.configService.get<boolean>(
      'AUTO_PROCESS_ON_STARTUP',
      false,
    );
    if (autoProcess) {
      this.logger.log('Auto-processing datasets on startup...');
      setTimeout(() => this.processAllDatasets(), 5000); // Delay to ensure all modules are ready
    }
  }

  @Cron(CronExpression.EVERY_WEEK, {
    name: 'weekly-dataset-processing',
    timeZone: 'UTC',
  })
  async handleWeeklyDatasetProcessing(): Promise<void> {
    await this.processAllDatasets();
  }

  // Alternative cron for custom schedule (configurable via env)
  @Cron('0 6 * * 1', {
    // Every Monday at 6 AM UTC
    name: 'custom-dataset-processing',
    timeZone: 'UTC',
  })
  async handleCustomScheduledProcessing(): Promise<void> {
    const customScheduleEnabled = this.configService.get<boolean>(
      'ENABLE_CUSTOM_SCHEDULE',
      true,
    );
    if (customScheduleEnabled) {
      await this.processAllDatasets();
    }
  }

  async processAllDatasets(): Promise<void> {
    if (this.isProcessing) {
      this.logger.warn('Dataset processing already in progress, skipping...');
      return;
    }

    this.isProcessing = true;
    this.lastRunTime = new Date();
    this.lastRunStatus = 'running';
    this.lastRunResults = [];

    this.logger.log('Starting scheduled dataset processing...');

    try {
      const results = await this.datasetService.processAllDatasets();

      this.lastRunResults = results;
      this.lastRunStatus = 'success';

      this.logger.log(
        `Completed scheduled dataset processing. Processed ${results.length} datasets.`,
      );

      // Cleanup old versions after successful processing
      await this.cleanupOldVersions();
    } catch (error) {
      this.lastRunStatus = 'failed';
      this.logger.error('Failed during scheduled dataset processing', error);

      await this.notifyProcessingFailure(error);
    } finally {
      this.isProcessing = false;
    }
  }

  async processSpecificDataset(datasetName: string): Promise<void> {
    this.logger.log(`Processing specific dataset: ${datasetName}`);

    try {
      const result =
        await this.datasetService.processAndUploadDataset(datasetName);
      this.logger.log(`Successfully processed dataset: ${datasetName}`, result);
    } catch (error) {
      this.logger.error(`Failed to process dataset: ${datasetName}`, error);
      throw error;
    }
  }

  async getSchedulerStatus(): Promise<{
    isProcessing: boolean;
    lastRunTime: string | null;
    lastRunStatus: string;
    lastRunResults: any[];
    nextRunTime: string | null;
    registeredDatasets: string[];
  }> {
    const nextRunTime = this.calculateNextRunTime();

    return {
      isProcessing: this.isProcessing,
      lastRunTime: this.lastRunTime?.toISOString() || null,
      lastRunStatus: this.lastRunStatus,
      lastRunResults: this.lastRunResults,
      nextRunTime: nextRunTime?.toISOString() || null,
      registeredDatasets: this.datasetService.getRegisteredProcessors(),
    };
  }

  private async cleanupOldVersions(): Promise<void> {
    this.logger.log('Starting cleanup of old dataset versions...');

    const registeredProcessors = this.datasetService.getRegisteredProcessors();

    for (const processorName of registeredProcessors) {
      try {
        await this.manifestService.cleanupOldVersions(processorName);
      } catch (error) {
        this.logger.error(
          `Failed to cleanup versions for: ${processorName}`,
          error,
        );
      }
    }

    this.logger.log('Completed cleanup of old dataset versions');
  }

  private calculateNextRunTime(): Date | null {
    try {
      // This is a simplified calculation for weekly runs on Monday 6 AM UTC
      const now = new Date();
      const nextMonday = new Date(now);

      // Calculate next Monday
      const daysUntilMonday = (7 - now.getDay() + 1) % 7 || 7;
      nextMonday.setDate(now.getDate() + daysUntilMonday);
      nextMonday.setHours(6, 0, 0, 0);

      return nextMonday;
    } catch (error) {
      this.logger.error('Failed to calculate next run time', error);
      return null;
    }
  }

  private async notifyProcessingFailure(error: any): Promise<void> {
    // TODO: Implement notification logic
    this.logger.error('Processing failure notification', {
      error: error.message,
      timestamp: new Date().toISOString(),
      lastRunResults: this.lastRunResults,
    });
  }

  // Manual trigger methods for admin/testing purposes
  async triggerManualProcessing(): Promise<string> {
    if (this.isProcessing) {
      throw new Error('Dataset processing already in progress');
    }

    // Start processing in background
    this.processAllDatasets().catch((error) => {
      this.logger.error('Manual processing failed', error);
    });

    return 'Manual dataset processing started';
  }

  async stopProcessing(): Promise<string> {
    if (!this.isProcessing) {
      return 'No processing currently running';
    }

    // Simplified stop mechanism
    // TODO: Implement graceful cancellation of ongoing operations
    this.isProcessing = false;
    this.lastRunStatus = 'failed';

    return 'Processing stopped';
  }

  // Dynamic cron job management
  async updateSchedule(cronExpression: string): Promise<void> {
    try {
      // For now, just log the request
      // TODO: Implement database configuration for cron schedule that gets checked on application restart
      this.logger.log(`Schedule update requested: ${cronExpression}`);
      this.logger.log(
        'Note: Dynamic schedule updates require application restart to take effect',
      );
      return;
    } catch (error) {
      this.logger.error('Failed to update schedule', error);
      throw error;
    }
  }
}
