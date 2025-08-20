# Blobbin Dataset Processing Service

A NestJS/TypeScript service that precomputes datasets weekly, stores them in S3, and serves them via CDN with manifest management.

## Features

- 🚀 **NestJS Framework** - Scalable Node.js server-side applications
- 📘 **TypeScript** - Type-safe development
- 📝 **Swagger/OpenAPI** - Auto-generated API documentation
- ✅ **Validation** - Request validation with class-validator
- 🎯 **Clean Architecture** - Modular structure with separation of concerns
- 🐳 **Docker Ready** - Multi-stage Dockerfile and docker-compose
- 🧪 **Testing Setup** - Jest configuration for unit and e2e tests
- 📏 **Code Quality** - ESLint and Prettier configuration
- 🔧 **Environment Config** - Environment-based configuration management

### Dataset Processing Features

- ⏰ **Scheduled Processing** - Weekly cron jobs for dataset generation
- ☁️ **S3 Storage** - Automated upload to AWS S3
- 🌐 **CDN Integration** - Optimized content delivery
- 📋 **Manifest System** - `latest.json` files for version tracking
- 🔄 **Version Management** - Multiple dataset versions with cleanup
- 📊 **Health Monitoring** - S3 and processing status checks
- 🎛️ **Admin API** - Manual triggering and status monitoring

## Project Structure

```
src/
├── main.ts                      # Application entry point
├── app.module.ts               # Root application module
├── app.controller.ts           # Root controller with health checks
├── app.service.ts              # Root service with system health
├── interfaces/
│   └── dataset.interface.ts    # Dataset processing interfaces
├── services/
│   ├── s3.service.ts          # AWS S3 operations
│   ├── dataset.service.ts     # Dataset processing orchestration
│   ├── manifest.service.ts    # Manifest (latest.json) management
│   └── scheduler.service.ts   # Cron job scheduling
├── processors/                 # Data processors
│   ├── example-dataset.processor.ts
│   └── analytics-dataset.processor.ts
└── modules/
    └── datasets/              # Dataset API endpoints
        ├── datasets.module.ts
        └── datasets.controller.ts
```

## Prerequisites

- Node.js 18 or higher
- npm or yarn
- Docker (optional, for containerized deployment)

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Setup

Copy the example environment file and configure AWS credentials:

```bash
cp .env.example .env
```

**Required Environment Variables:**
- `AWS_REGION` - Your AWS region (e.g., `us-east-1`)
- `AWS_ACCESS_KEY_ID` - AWS access key with S3 permissions
- `AWS_SECRET_ACCESS_KEY` - AWS secret access key
- `AWS_S3_BUCKET` - S3 bucket name for dataset storage
- `CDN_DOMAIN` - (Optional) CloudFront or CDN domain

### 3. Start Development Server

```bash
npm run start:dev
```

The application will start on `http://localhost:3000`

### 4. Access API Documentation

Visit `http://localhost:3000/api` to view the Swagger API documentation.

### 5. Verify Setup

Check system health at `http://localhost:3000/health` to ensure S3 connectivity.

## Available Scripts

### Development
- `npm run start:dev` - Start in development mode with hot reload
- `npm run start:debug` - Start in debug mode

### Production
- `npm run build` - Build the application
- `npm run start:prod` - Start in production mode

### Testing
- `npm test` - Run unit tests
- `npm run test:watch` - Run tests in watch mode
- `npm run test:cov` - Run tests with coverage
- `npm run test:e2e` - Run end-to-end tests

### Code Quality
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

## API Endpoints

### Health & Status
- `GET /` - Application info
- `GET /health` - Comprehensive health check (S3, scheduler, etc.)

### Dataset Management
- `GET /datasets` - List all available datasets
- `GET /datasets/:name` - Get dataset manifest and metadata
- `GET /datasets/:name/latest` - Get latest version info
- `GET /datasets/:name/versions` - Get all versions (with optional deprecated filter)
- `GET /datasets/:name/download` - Get CDN download URL
- `GET /datasets/:name/data` - Get dataset data directly (use sparingly)

### Admin Endpoints
- `POST /datasets/:name/process` - Manually trigger specific dataset processing
- `POST /datasets/process-all` - Manually trigger all datasets processing
- `GET /datasets/admin/status` - Get processing status and scheduler info

## Docker Deployment

### Build and Run with Docker

```bash
# Build the image
docker build -t blobbin .

# Run the container
docker run -p 3000:3000 blobbin
```

### Using Docker Compose

```bash
# Start all services
docker-compose up -d

# Stop all services
docker-compose down
```

## Architecture Overview

### Dataset Processing Flow

1. **Scheduled Processing**: Cron job runs weekly (Monday 6 AM UTC)
2. **Data Generation**: Each processor generates/fetches its dataset
3. **Validation**: Data is validated before upload
4. **S3 Upload**: JSON dataset uploaded to S3 with versioning
5. **Manifest Update**: `latest.json` manifest updated with new version info
6. **CDN Sync**: Files automatically available via CDN

### S3 Structure

```
your-bucket/
├── datasets/
│   ├── example-dataset/
│   │   ├── 2024.1.abc123.json
│   │   └── 2024.2.def456.json
│   └── analytics-dataset/
│       ├── 2024.1.ghi789.json
│       └── 2024.2.jkl012.json
└── manifests/
    ├── example-dataset/
    │   └── latest.json
    └── analytics-dataset/
        └── latest.json
```

### Creating New Dataset Processors

1. **Implement DataProcessor Interface**:
```typescript
@Injectable()
export class MyDatasetProcessor implements DataProcessor {
  readonly name = 'my-dataset';
  
  async process(): Promise<ProcessedDataset> {
    // Fetch/generate your data
    const data = await this.fetchData();
    
    return {
      metadata: {
        id: uuidv4(),
        name: this.name,
        description: 'My custom dataset',
        // ... other metadata
      },
      data,
    };
  }
  
  validate(data: any): boolean {
    // Validate your data structure
    return true;
  }
}
```

2. **Register in AppModule**:
```typescript
// Add to providers and register in onModuleInit
this.datasetService.registerProcessor(this.myProcessor);
```

### Manifest Structure

Each dataset has a `latest.json` manifest:
```json
{
  "latest": {
    "version": "2024.2.abc123",
    "url": "https://bucket.s3.region.amazonaws.com/datasets/name/version.json",
    "cdnUrl": "https://cdn.example.com/datasets/name/version.json",
    "createdAt": "2024-01-08T06:00:00.000Z",
    "size": 1024000,
    "checksum": "sha256hash"
  },
  "versions": [...],
  "metadata": {
    "name": "dataset-name",
    "description": "Dataset description",
    "updateFrequency": "weekly",
    "nextUpdate": "2024-01-15T06:00:00.000Z"
  }
}
```

## Testing

The project includes Jest configuration for both unit and e2e testing:

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PORT` | Application port | `3000` | No |
| `NODE_ENV` | Environment mode | `development` | No |
| `AWS_REGION` | AWS region | - | Yes |
| `AWS_ACCESS_KEY_ID` | AWS access key | - | Yes |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key | - | Yes |
| `AWS_S3_BUCKET` | S3 bucket name | - | Yes |
| `CDN_DOMAIN` | CDN domain (optional) | - | No |
| `DATASET_CRON_SCHEDULE` | Cron schedule | `0 6 * * 1` | No |
| `ENABLE_CUSTOM_SCHEDULE` | Enable custom schedule | `true` | No |
| `AUTO_PROCESS_ON_STARTUP` | Process on startup | `false` | No |
| `LOG_LEVEL` | Logging level | `debug` | No |
| `CORS_ORIGIN` | CORS origin | `http://localhost:3000` | No |

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass
6. Submit a pull request

## License

This project is licensed under the MIT License.
