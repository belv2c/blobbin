import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface S3UploadResult {
  key: string;
  bucket: string;
  location: string;
  etag: string;
  size: number;
}

@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;

  constructor(private configService: ConfigService) {
    this.bucketName = this.configService.get<string>('AWS_S3_BUCKET');
    
    this.s3Client = new S3Client({
      region: this.configService.get<string>('AWS_REGION'),
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID'),
        secretAccessKey: this.configService.get<string>('AWS_SECRET_ACCESS_KEY'),
      },
    });
  }

  async uploadJson(key: string, data: any): Promise<S3UploadResult> {
    try {
      const jsonContent = JSON.stringify(data, null, 2);
      const buffer = Buffer.from(jsonContent, 'utf-8');

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: buffer,
        ContentType: 'application/json',
        ContentEncoding: 'utf-8',
        CacheControl: 'public, max-age=3600', // 1 hour cache
        Metadata: {
          'upload-timestamp': new Date().toISOString(),
          'content-size': buffer.length.toString(),
        },
      });

      const result = await this.s3Client.send(command);

      this.logger.log(`Successfully uploaded JSON to S3: ${key}`);

      return {
        key,
        bucket: this.bucketName,
        location: `https://${this.bucketName}.s3.${this.configService.get('AWS_REGION')}.amazonaws.com/${key}`,
        etag: result.ETag?.replace(/"/g, '') || '',
        size: buffer.length,
      };
    } catch (error) {
      this.logger.error(`Failed to upload JSON to S3: ${key}`, error);
      throw error;
    }
  }

  async downloadJson<T = any>(key: string): Promise<T> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const result = await this.s3Client.send(command);
      const content = await result.Body?.transformToString();

      if (!content) {
        throw new Error(`No content found for key: ${key}`);
      }

      return JSON.parse(content);
    } catch (error) {
      this.logger.error(`Failed to download JSON from S3: ${key}`, error);
      throw error;
    }
  }

  async fileExists(key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      return true;
    } catch (error) {
      if (error.name === 'NotFound') {
        return false;
      }
      this.logger.error(`Error checking file existence: ${key}`, error);
      throw error;
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      await this.s3Client.send(command);
      this.logger.log(`Successfully deleted file from S3: ${key}`);
    } catch (error) {
      this.logger.error(`Failed to delete file from S3: ${key}`, error);
      throw error;
    }
  }

  async getSignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      return await getSignedUrl(this.s3Client, command, { expiresIn });
    } catch (error) {
      this.logger.error(`Failed to generate signed URL for: ${key}`, error);
      throw error;
    }
  }

  async getFileMetadata(key: string): Promise<any> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });

      const result = await this.s3Client.send(command);
      
      return {
        contentLength: result.ContentLength,
        lastModified: result.LastModified,
        etag: result.ETag?.replace(/"/g, ''),
        metadata: result.Metadata,
        contentType: result.ContentType,
      };
    } catch (error) {
      this.logger.error(`Failed to get file metadata: ${key}`, error);
      throw error;
    }
  }

  getPublicUrl(key: string): string {
    const region = this.configService.get<string>('AWS_REGION');
    return `https://${this.bucketName}.s3.${region}.amazonaws.com/${key}`;
  }

  getCdnUrl(key: string): string {
    const cdnDomain = this.configService.get<string>('CDN_DOMAIN');
    return cdnDomain ? `https://${cdnDomain}/${key}` : this.getPublicUrl(key);
  }
}
