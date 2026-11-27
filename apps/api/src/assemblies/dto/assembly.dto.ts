import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AssemblyCheckInInput, CreateAssemblyInput } from '@agora/shared';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateAssemblyDto implements CreateAssemblyInput {
  @ApiProperty({ example: 'Asamblea General Ordinaria 2026' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional({ example: 'Revisión de presupuesto y proyectos estudiantiles.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: 'Auditorio Edificio Nahmías' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  location?: string;

  @ApiProperty({ example: '2026-11-28T18:00:00.000Z' })
  @IsDateString()
  scheduledAt: string;

  @ApiProperty({ example: 30, minimum: 1, maximum: 100, default: 30 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  quorumPercentage: number = 30;

  @ApiProperty({ example: 30, minimum: 10, maximum: 120, default: 30 })
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(120)
  qrRotationSeconds: number = 30;
}

export class AssemblyCheckInDto implements AssemblyCheckInInput {
  @ApiProperty({ example: 'v1.clxassembly123.5891234.abc123signature' })
  @IsString()
  @MinLength(10)
  token: string;
}
