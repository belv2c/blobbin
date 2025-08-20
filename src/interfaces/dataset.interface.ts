export interface DatasetMetadata {
  id: string;
  name: string;
  description: string;
  version: string;
  createdAt: Date;
  updatedAt: Date;
  size: number;
  recordCount: number;
  checksum: string;
  tags: string[];
}

export interface DatasetManifest {
  latest: {
    version: string;
    url: string;
    cdnUrl: string;
    createdAt: string;
    size: number;
    checksum: string;
  };
  versions: Array<{
    version: string;
    url: string;
    cdnUrl: string;
    createdAt: string;
    size: number;
    checksum: string;
    deprecated?: boolean;
  }>;
  metadata: {
    name: string;
    description: string;
    updateFrequency: string;
    nextUpdate: string;
    totalVersions: number;
  };
}

export interface ProcessedDataset {
  metadata: DatasetMetadata;
  data: any;
}

export interface DataProcessor {
  name: string;
  process(): Promise<ProcessedDataset>;
  validate(data: any): boolean;
}
