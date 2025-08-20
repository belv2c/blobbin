import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Service } from './services/s3.service';
import { SchedulerService } from './services/scheduler.service';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly s3Service: S3Service,
    private readonly schedulerService: SchedulerService,
  ) {}

  getHello(): string {
    return 'Welcome to Blobbin Dataset Processing API!';
  }

  async healthCheck(): Promise<{ 
    status: string; 
    timestamp: string; 
    services: Record<string, any>;
    environment: string;
  }> {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      environment: this.configService.get('NODE_ENV', 'development'),
      services: {
        s3: await this.checkS3Health(),
        scheduler: await this.checkSchedulerHealth(),
      },
    };

    // Overall health is unhealthy if any service is down
    const allHealthy = Object.values(health.services).every(service => service.status === 'healthy');
    if (!allHealthy) {
      health.status = 'unhealthy';
    }

    return health;
  }

  private async checkS3Health(): Promise<any> {
    try {
      // Try to check if bucket exists by attempting to list objects (with limit 1)
      const bucket = this.configService.get('AWS_S3_BUCKET');
      if (!bucket) {
        return {
          status: 'unhealthy',
          error: 'S3 bucket not configured',
        };
      }

      // Simple test - try to get file metadata for a test file
      // This will succeed even if the file doesn't exist (we'll get a NotFound error)
      // but will fail if there are authentication/permission issues
      try {
        await this.s3Service.fileExists('health-check-test');
      } catch (error) {
        // If it's just a NotFound error, S3 is actually working
        if (error.name !== 'NotFound') {
          throw error;
        }
      }

      return {
        status: 'healthy',
        bucket,
        region: this.configService.get('AWS_REGION'),
      };
    } catch (error) {
      this.logger.error('S3 health check failed', error);
      return {
        status: 'unhealthy',
        error: error.message,
      };
    }
  }

  private async checkSchedulerHealth(): Promise<any> {
    try {
      const status = await this.schedulerService.getSchedulerStatus();
      
      return {
        status: 'healthy',
        isProcessing: status.isProcessing,
        lastRunTime: status.lastRunTime,
        lastRunStatus: status.lastRunStatus,
        nextRunTime: status.nextRunTime,
        registeredDatasets: status.registeredDatasets.length,
      };
    } catch (error) {
      this.logger.error('Scheduler health check failed', error);
      return {
        status: 'unhealthy',
        error: error.message,
      };
    }
  }
}
