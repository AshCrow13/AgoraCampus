import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { CastVoteInput, CreateElectionInput, CreateElectionOptionInput } from '@agora/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateElectionOptionDto implements CreateElectionOptionInput {
  @ApiProperty({ example: 'Lista A — Impulso Estudiantil' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label: string;

  @ApiPropertyOptional({ example: 'Propuesta enfocada en bienestar y laboratorios' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class CreateElectionDto implements CreateElectionInput {
  @ApiProperty({ example: 'Elección Directiva CEE 2026' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional({ example: 'Votación electrónica secreta y auditable.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: '2026-11-28T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiProperty({ example: '2026-12-05T23:59:59.000Z' })
  @IsDateString()
  endsAt: string;

  @ApiProperty({ type: [CreateElectionOptionDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CreateElectionOptionDto)
  options: CreateElectionOptionDto[];
}

export class CastVoteDto implements CastVoteInput {
  @ApiProperty({ example: 'clxoption123' })
  @IsString()
  @MinLength(1)
  optionId: string;
}
