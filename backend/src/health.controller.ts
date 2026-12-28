import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOperation,
  ApiProperty,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiData } from './common/decorators/api-data.decorator';
import { PrismaService } from './prisma/prisma.service';

const DATABASE_TIMEOUT_MS = 2000;

class HealthDto {
  @ApiProperty({ example: 'ok' })
  status: string;

  @ApiProperty({ example: 'ok' })
  database: string;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'A API está no ar e fala com o banco' })
  @ApiData(200, HealthDto)
  @ApiResponse({ status: 503, description: 'O banco não respondeu em 2 s' })
  async check(): Promise<HealthDto> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('timeout')),
            DATABASE_TIMEOUT_MS,
          );
        }),
      ]);
      return { status: 'ok', database: 'ok' };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'unavailable',
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
