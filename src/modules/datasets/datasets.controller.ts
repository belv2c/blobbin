import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  HttpException,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiSecurity,
} from '@nestjs/swagger';
import { DatasetService } from '../../services/dataset.service';
import { ManifestService } from '../../services/manifest.service';
import { SchedulerService } from '../../services/scheduler.service';
import { S3Service } from '../../services/s3.service';

@ApiTags('datasets')
@Controller('datasets')
export class DatasetsController {
  constructor(
    private readonly datasetService: DatasetService,
    private readonly manifestService: ManifestService,
    private readonly schedulerService: SchedulerService,
    private readonly s3Service: S3Service,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get list of all available datasets' })
  @ApiResponse({ status: 200, description: 'List of available datasets' })
  async getDatasets() {
    try {
      const registeredProcessors = this.datasetService.getRegisteredProcessors();
      const datasets = [];

      for (const processorName of registeredProcessors) {
        try {
          const manifest = await this.manifestService.getManifest(processorName);
          datasets.push({
            name: processorName,
            ...manifest.metadata,
            latest: manifest.latest,
          });
        } catch (error) {
          // If manifest doesn't exist, include basic info
          datasets.push({
            name: processorName,
            description: `Dataset: ${processorName}`,
            status: 'not_processed',
          });
        }
      }

      return {
        totalDatasets: datasets.length,
        datasets,
      };
    } catch (error) {
      throw new HttpException(
        'Failed to get datasets list',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':name')
  @ApiOperation({ summary: 'Get dataset manifest and metadata' })
  @ApiParam({ name: 'name', description: 'Dataset name' })
  @ApiResponse({ status: 200, description: 'Dataset manifest' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async getDataset(@Param('name') name: string) {
    try {
      const manifest = await this.manifestService.getManifest(name);
      return manifest;
    } catch (error) {
      throw new HttpException(
        `Dataset '${name}' not found`,
        HttpStatus.NOT_FOUND,
      );
    }
  }

  @Get(':name/latest')
  @ApiOperation({ summary: 'Get latest dataset manifest info' })
  @ApiParam({ name: 'name', description: 'Dataset name' })
  @ApiResponse({ status: 200, description: 'Latest dataset version info' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async getLatestDataset(@Param('name') name: string) {
    try {
      const manifest = await this.manifestService.getManifest(name);
      return {
        name,
        latest: manifest.latest,
        metadata: manifest.metadata,
      };
    } catch (error) {
      throw new HttpException(
        `Dataset '${name}' not found`,
        HttpStatus.NOT_FOUND,
      );
    }
  }

  @Get(':name/versions')
  @ApiOperation({ summary: 'Get all versions of a dataset' })
  @ApiParam({ name: 'name', description: 'Dataset name' })
  @ApiQuery({ name: 'includeDeprecated', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Dataset versions' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async getDatasetVersions(
    @Param('name') name: string,
    @Query('includeDeprecated') includeDeprecated?: boolean,
  ) {
    try {
      const manifest = await this.manifestService.getManifest(name);
      
      let versions = manifest.versions;
      if (!includeDeprecated) {
        versions = versions.filter(v => !v.deprecated);
      }

      return {
        name,
        totalVersions: versions.length,
        versions,
      };
    } catch (error) {
      throw new HttpException(
        `Dataset '${name}' not found`,
        HttpStatus.NOT_FOUND,
      );
    }
  }

  @Get(':name/download')
  @ApiOperation({ summary: 'Download dataset (redirects to CDN)' })
  @ApiParam({ name: 'name', description: 'Dataset name' })
  @ApiQuery({ name: 'version', required: false, description: 'Specific version to download' })
  @ApiResponse({ status: 302, description: 'Redirect to CDN URL' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async downloadDataset(
    @Param('name') name: string,
    @Query('version') version?: string,
  ) {
    try {
      const manifest = await this.manifestService.getManifest(name);
      
      const targetVersion = version || manifest.latest.version;
      const versionInfo = version 
        ? manifest.versions.find(v => v.version === version)
        : manifest.latest;

      if (!versionInfo) {
        throw new HttpException(
          `Version '${targetVersion}' not found for dataset '${name}'`,
          HttpStatus.NOT_FOUND,
        );
      }

      // Return CDN URL for client-side redirect or direct download
      return {
        downloadUrl: versionInfo.cdnUrl,
        version: versionInfo.version,
        size: versionInfo.size,
        checksum: versionInfo.checksum,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get download URL for dataset '${name}'`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':name/data')
  @ApiOperation({ summary: 'Get dataset data directly (use sparingly)' })
  @ApiParam({ name: 'name', description: 'Dataset name' })
  @ApiQuery({ name: 'version', required: false, description: 'Specific version' })
  @ApiResponse({ status: 200, description: 'Dataset data' })
  @ApiResponse({ status: 404, description: 'Dataset not found' })
  async getDatasetData(
    @Param('name') name: string,
    @Query('version') version?: string,
  ) {
    try {
      const data = await this.datasetService.downloadDataset(name, version);
      return data;
    } catch (error) {
      throw new HttpException(
        `Failed to get data for dataset '${name}'`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  // Admin endpoints for dataset management
  @Post(':name/process')
  @ApiOperation({ summary: 'Manually trigger dataset processing (Admin)' })
  @ApiParam({ name: 'name', description: 'Dataset name' })
  @ApiSecurity('api-key')
  @ApiResponse({ status: 200, description: 'Dataset processing started' })
  @ApiResponse({ status: 404, description: 'Dataset processor not found' })
  async processDataset(@Param('name') name: string) {
    try {
      await this.schedulerService.processSpecificDataset(name);
      return {
        message: `Dataset '${name}' processing completed successfully`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new HttpException(
        `Failed to process dataset '${name}': ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('process-all')
  @ApiOperation({ summary: 'Manually trigger all datasets processing (Admin)' })
  @ApiSecurity('api-key')
  @ApiResponse({ status: 200, description: 'All datasets processing started' })
  async processAllDatasets() {
    try {
      const result = await this.schedulerService.triggerManualProcessing();
      return {
        message: result,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new HttpException(
        error.message,
        HttpStatus.CONFLICT,
      );
    }
  }

  @Get('admin/status')
  @ApiOperation({ summary: 'Get processing status (Admin)' })
  @ApiSecurity('api-key')
  @ApiResponse({ status: 200, description: 'Processing status' })
  async getProcessingStatus() {
    try {
      const status = await this.schedulerService.getSchedulerStatus();
      return status;
    } catch (error) {
      throw new HttpException(
        'Failed to get processing status',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
