import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DOCUMENT_CATEGORIES, type DocumentCategory } from '@agora/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UploadDocumentDto {
  @ApiProperty({ example: 'Acta Asamblea General Marzo 2026' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ enum: DOCUMENT_CATEGORIES, default: 'OTRO' })
  @IsIn(DOCUMENT_CATEGORIES)
  category: DocumentCategory = 'OTRO';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  isPublicToMembers?: boolean;
}
