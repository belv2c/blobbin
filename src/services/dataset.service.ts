import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';
import { S3Service } from './s3.service';
import { ManifestService } from './manifest.service';
import {
  DataProcessor,
  ProcessedDataset,
  DatasetMetadata,
} from '../interfaces/dataset.interface';

@Injectable()
export class DatasetService {
  private readonly logger = new Logger(DatasetService.name);
  private readonly processors = new Map<string, DataProcessor>();

  constructor(
    private readonly s3Service: S3Service,
    private readonly manifestService: ManifestService,
    private readonly configService: ConfigService,
  ) {}

  registerProcessor(processor: DataProcessor): void {
    this.processors.set(processor.name, processor);
    this.logger.log(`Registered dataset processor: ${processor.name}`);
  }

  getRegisteredProcessors(): string[] {
    return Array.from(this.processors.keys());
  }

  async processAndUploadDataset(processorName: string): Promise<DatasetMetadata> {
    const processor = this.processors.get(processorName);
    if (!processor) {
      throw new Error(`No processor found with name: ${processorName}`);
    }

    this.logger.log(`Starting dataset processing with: ${processorName}`);

    try {
      // Process the dataset
      const processedDataset = await processor.process();
      
      // Validate the processed data
      if (!processor.validate(processedDataset.data)) {
        throw new Error(`Dataset validation failed for processor: ${processorName}`);
      }

      // Generate version and metadata
      const version = this.generateVersion();
      const datasetWithVersion = {
        ...processedDataset,
        metadata: {
          ...processedDataset.metadata,
          version,
          updatedAt: new Date(),
        },
      };

      // Calculate checksum
      const checksum = this.calculateChecksum(datasetWithVersion.data);
      datasetWithVersion.metadata.checksum = checksum;

      // Upload to S3
      const s3Key = `datasets/${processorName}/${version}.json`;
      const uploadResult = await this.s3Service.uploadJson(s3Key, datasetWithVersion);

      // Update metadata with upload info
      const finalMetadata: DatasetMetadata = {
        ...datasetWithVersion.metadata,
        size: uploadResult.size,
      };

      // Update manifest
      await this.manifestService.updateManifest(processorName, {
        version,
        url: uploadResult.location,
        cdnUrl: this.s3Service.getCdnUrl(s3Key),
        createdAt: new Date().toISOString(),
        size: uploadResult.size,
        checksum,
      });

      this.logger.log(
        `Successfully processed and uploaded dataset: ${processorName} v${version}`,
      );

      return finalMetadata;
    } catch (error) {
      this.logger.error(
        `Failed to process dataset with processor: ${processorName}`,
        error,
      );
      throw error;
    }
  }

  async processAllDatasets(): Promise<DatasetMetadata[]> {
    const results: DatasetMetadata[] = [];
    const processorNames = Array.from(this.processors.keys());

    this.logger.log(`Processing ${processorNames.length} datasets`);

    for (const processorName of processorNames) {
      try {
        const metadata = await this.processAndUploadDataset(processorName);
        results.push(metadata);
      } catch (error) {
        this.logger.error(
          `Failed to process dataset: ${processorName}`,
          error,
        );
        // Continue processing other datasets even if one fails
      }
    }

    this.logger.log(`Completed processing ${results.length}/${processorNames.length} datasets`);
    return results;
  }

  async getDatasetInfo(processorName: string): Promise<any> {
    try {
      return await this.manifestService.getManifest(processorName);
    } catch (error) {
      this.logger.error(`Failed to get dataset info: ${processorName}`, error);
      throw error;
    }
  }

  async downloadDataset(processorName: string, version?: string): Promise<any> {
    try {
      const manifest = await this.manifestService.getManifest(processorName);
      
      const targetVersion = version || manifest.latest.version;
      const versionInfo = version 
        ? manifest.versions.find(v => v.version === version)
        : manifest.latest;

      if (!versionInfo) {
        throw new Error(`Version ${targetVersion} not found for dataset: ${processorName}`);
      }

      const s3Key = `datasets/${processorName}/${targetVersion}.json`;
      return await this.s3Service.downloadJson(s3Key);
    } catch (error) {
      this.logger.error(
        `Failed to download dataset: ${processorName} v${version || 'latest'}`,
        error,
      );
      throw error;
    }
  }

  private generateVersion(): string {
    const now = new Date();
    const year = now.getFullYear();
    const week = this.getWeekNumber(now);
    return `${year}.${week}.${uuidv4().slice(0, 8)}`;
  }

  private getWeekNumber(date: Date): number {
    const firstDayOfYear = new Date(date.getFullYear(), 0, 1);
    const pastDaysOfYear = (date.getTime() - firstDayOfYear.getTime()) / 86400000;
    return Math.ceil((pastDaysOfYear + firstDayOfYear.getDay() + 1) / 7);
  }

  private calculateChecksum(data: any): string {
    const jsonString = JSON.stringify(data, Object.keys(data).sort());
    return crypto.createHash('sha256').update(jsonString).digest('hex');
  }
}
