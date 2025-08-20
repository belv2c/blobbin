import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import {
  DataProcessor,
  ProcessedDataset,
  DatasetMetadata,
} from '../interfaces/dataset.interface';

@Injectable()
export class ExampleDatasetProcessor implements DataProcessor {
  private readonly logger = new Logger(ExampleDatasetProcessor.name);
  readonly name = 'example-dataset';

  async process(): Promise<ProcessedDataset> {
    this.logger.log('Starting example dataset processing...');

    try {
      // Simulate data processing
      const data = await this.generateExampleData();
      
      const metadata: DatasetMetadata = {
        id: uuidv4(),
        name: this.name,
        description: 'Example dataset with sample data for demonstration',
        version: '', // Will be set by DatasetService
        createdAt: new Date(),
        updatedAt: new Date(),
        size: 0, // Will be calculated during upload
        recordCount: data.records.length,
        checksum: '', // Will be calculated by DatasetService
        tags: ['example', 'demo', 'sample'],
      };

      this.logger.log(`Generated ${data.records.length} records for example dataset`);

      return {
        metadata,
        data,
      };
    } catch (error) {
      this.logger.error('Failed to process example dataset', error);
      throw error;
    }
  }

  validate(data: any): boolean {
    try {
      // Validate the data structure
      if (!data || typeof data !== 'object') {
        this.logger.error('Data is not an object');
        return false;
      }

      if (!Array.isArray(data.records)) {
        this.logger.error('Data.records is not an array');
        return false;
      }

      if (data.records.length === 0) {
        this.logger.error('Data.records is empty');
        return false;
      }

      // Validate each record has required fields
      for (const record of data.records) {
        if (!record.id || !record.name || !record.timestamp) {
          this.logger.error('Record missing required fields', record);
          return false;
        }
      }

      // Validate metadata
      if (!data.metadata || !data.metadata.generatedAt || !data.metadata.version) {
        this.logger.error('Data metadata is invalid');
        return false;
      }

      this.logger.log('Example dataset validation passed');
      return true;
    } catch (error) {
      this.logger.error('Validation failed with error', error);
      return false;
    }
  }

  private async generateExampleData(): Promise<any> {
    // Simulate some processing time
    await new Promise(resolve => setTimeout(resolve, 1000));

    const records = [];
    const categories = ['technology', 'science', 'business', 'health', 'education'];
    const statuses = ['active', 'inactive', 'pending'];

    // Generate 1000 sample records
    for (let i = 1; i <= 1000; i++) {
      records.push({
        id: i,
        name: `Sample Record ${i}`,
        category: categories[Math.floor(Math.random() * categories.length)],
        status: statuses[Math.floor(Math.random() * statuses.length)],
        value: Math.floor(Math.random() * 1000),
        timestamp: new Date(
          Date.now() - Math.floor(Math.random() * 365 * 24 * 60 * 60 * 1000)
        ).toISOString(),
        metadata: {
          source: 'example-generator',
          processed: true,
          tags: this.generateRandomTags(),
        },
      });
    }

    return {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: '1.0',
        totalRecords: records.length,
        categories: categories,
        description: 'Sample dataset generated for demonstration purposes',
      },
      records,
      summary: {
        totalRecords: records.length,
        categoryCounts: this.getCategoryCounts(records, categories),
        statusCounts: this.getStatusCounts(records, statuses),
      },
    };
  }

  private generateRandomTags(): string[] {
    const allTags = ['important', 'urgent', 'reviewed', 'archived', 'featured', 'draft'];
    const numTags = Math.floor(Math.random() * 3) + 1;
    const shuffled = allTags.sort(() => 0.5 - Math.random());
    return shuffled.slice(0, numTags);
  }

  private getCategoryCounts(records: any[], categories: string[]): Record<string, number> {
    const counts: Record<string, number> = {};
    categories.forEach(cat => counts[cat] = 0);
    records.forEach(record => counts[record.category]++);
    return counts;
  }

  private getStatusCounts(records: any[], statuses: string[]): Record<string, number> {
    const counts: Record<string, number> = {};
    statuses.forEach(status => counts[status] = 0);
    records.forEach(record => counts[record.status]++);
    return counts;
  }
}
