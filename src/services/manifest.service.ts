import { Injectable, Logger } from '@nestjs/common';
import { S3Service } from './s3.service';
import { DatasetManifest } from '../interfaces/dataset.interface';

export interface VersionInfo {
  version: string;
  url: string;
  cdnUrl: string;
  createdAt: string;
  size: number;
  checksum: string;
  deprecated?: boolean;
}

@Injectable()
export class ManifestService {
  private readonly logger = new Logger(ManifestService.name);
  private readonly maxVersionsToKeep = 10; // Keep last 10 versions

  constructor(private readonly s3Service: S3Service) {}

  async updateManifest(
    datasetName: string,
    versionInfo: VersionInfo,
  ): Promise<void> {
    try {
      // Get existing manifest or create new one
      let manifest: DatasetManifest;

      try {
        manifest = await this.getManifest(datasetName);
      } catch (error) {
        // Create new manifest if it doesn't exist
        manifest = this.createNewManifest(datasetName);
      }

      // Update latest version
      manifest.latest = versionInfo;

      // Add to versions list
      const existingVersionIndex = manifest.versions.findIndex(
        (v) => v.version === versionInfo.version,
      );

      if (existingVersionIndex >= 0) {
        // Update existing version
        manifest.versions[existingVersionIndex] = versionInfo;
      } else {
        // Add new version
        manifest.versions.unshift(versionInfo);
      }

      // Sort versions by creation date (newest first)
      manifest.versions.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );

      // Trim to max versions and mark old versions as deprecated
      if (manifest.versions.length > this.maxVersionsToKeep) {
        const versionsToKeep = manifest.versions.slice(
          0,
          this.maxVersionsToKeep,
        );
        const versionsToDeprecate = manifest.versions.slice(
          this.maxVersionsToKeep,
        );

        // Mark older versions as deprecated
        versionsToDeprecate.forEach((v) => (v.deprecated = true));

        manifest.versions = [
          ...versionsToKeep,
          ...versionsToDeprecate.slice(0, 5),
        ]; // Keep 5 deprecated
      }

      // Update metadata
      manifest.metadata.totalVersions = manifest.versions.length;
      manifest.metadata.nextUpdate = this.calculateNextUpdate();

      // Upload updated manifest
      const manifestKey = `manifests/${datasetName}/latest.json`;
      await this.s3Service.uploadJson(manifestKey, manifest);

      // Also upload a timestamped version of the manifest
      const timestampedKey = `manifests/${datasetName}/${versionInfo.version}.json`;
      await this.s3Service.uploadJson(timestampedKey, manifest);

      this.logger.log(`Updated manifest for dataset: ${datasetName}`);
    } catch (error) {
      this.logger.error(`Failed to update manifest for: ${datasetName}`, error);
      throw error;
    }
  }

  async getManifest(datasetName: string): Promise<DatasetManifest> {
    try {
      const manifestKey = `manifests/${datasetName}/latest.json`;
      return await this.s3Service.downloadJson<DatasetManifest>(manifestKey);
    } catch (error) {
      this.logger.error(`Failed to get manifest for: ${datasetName}`, error);
      throw error;
    }
  }

  private createNewManifest(datasetName: string): DatasetManifest {
    return {
      latest: {
        version: '',
        url: '',
        cdnUrl: '',
        createdAt: '',
        size: 0,
        checksum: '',
      },
      versions: [],
      metadata: {
        name: datasetName,
        description: `Dataset: ${datasetName}`,
        updateFrequency: 'weekly',
        nextUpdate: this.calculateNextUpdate(),
        totalVersions: 0,
      },
    };
  }

  private calculateNextUpdate(): string {
    const now = new Date();
    const nextWeek = new Date(now);

    // Calculate next Monday at 6 AM UTC
    const daysUntilMonday = (7 - now.getDay() + 1) % 7 || 7;
    nextWeek.setDate(now.getDate() + daysUntilMonday);
    nextWeek.setHours(6, 0, 0, 0);

    return nextWeek.toISOString();
  }

  async cleanupOldVersions(datasetName: string): Promise<void> {
    try {
      const manifest = await this.getManifest(datasetName);

      // Find deprecated versions older than 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const versionsToDelete = manifest.versions.filter(
        (version) =>
          version.deprecated && new Date(version.createdAt) < thirtyDaysAgo,
      );

      for (const version of versionsToDelete) {
        try {
          const s3Key = `datasets/${datasetName}/${version.version}.json`;
          await this.s3Service.deleteFile(s3Key);

          // Remove from manifest
          const index = manifest.versions.findIndex(
            (v) => v.version === version.version,
          );
          if (index >= 0) {
            manifest.versions.splice(index, 1);
          }
        } catch (error) {
          this.logger.error(
            `Failed to delete version ${version.version}`,
            error,
          );
        }
      }

      // Update manifest if any versions were deleted
      if (versionsToDelete.length > 0) {
        manifest.metadata.totalVersions = manifest.versions.length;
        const manifestKey = `manifests/${datasetName}/latest.json`;
        await this.s3Service.uploadJson(manifestKey, manifest);

        this.logger.log(
          `Cleaned up ${versionsToDelete.length} old versions for dataset: ${datasetName}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to cleanup old versions for: ${datasetName}`,
        error,
      );
      throw error;
    }
  }
}
