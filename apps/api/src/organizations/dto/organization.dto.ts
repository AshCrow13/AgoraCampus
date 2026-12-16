import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CreateCareerInput,
  type CreateOrganizationInput,
  IDENTIFIER_TYPES,
  type IdentifierType,
  ORG_ROLES,
  type OrgRole,
  type UpdateCareerInput,
  type UpdateMembershipInput,
  type UpdateOrganizationInput,
} from '@agora/shared';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateOrganizationDto implements CreateOrganizationInput {
  @ApiProperty({ example: 'cee-derecho-uch' })
  @IsString()
  @MinLength(2)
  @MaxLength(48)
  @Matches(/^[a-z0-9-]+$/, { message: 'slug solo puede contener minúsculas, números y guiones' })
  slug: string;

  @ApiProperty({ example: 'Centro de Estudiantes de Derecho' })
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name: string;

  @ApiPropertyOptional({ example: 'CEE Derecho' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  shortName?: string;

  @ApiProperty({ example: ['derecho.uch.cl'] })
  @IsArray()
  @IsString({ each: true })
  allowedDomains: string[];

  @ApiProperty({ enum: IDENTIFIER_TYPES, example: 'RUT' })
  @IsIn(IDENTIFIER_TYPES)
  identifierType: IdentifierType;

  @ApiProperty({ example: 'RUT' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  identifierLabel: string;

  @ApiProperty({ example: '#1e3a8a' })
  @Matches(/^#[0-9a-fA-F]{6}$/)
  primaryColor: string;

  @ApiProperty({ example: '#0f766e' })
  @Matches(/^#[0-9a-fA-F]{6}$/)
  secondaryColor: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  logoUrl?: string | null;
}

export class UpdateOrganizationDto implements UpdateOrganizationInput {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  shortName?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedDomains?: string[];

  @ApiPropertyOptional({ enum: IDENTIFIER_TYPES })
  @IsOptional()
  @IsIn(IDENTIFIER_TYPES)
  identifierType?: IdentifierType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  identifierLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  secondaryColor?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  logoUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCareerDto implements CreateCareerInput {
  @ApiProperty({ example: 'ICI' })
  @IsString()
  @MinLength(2)
  @MaxLength(16)
  code: string;

  @ApiProperty({ example: 'Ingeniería Civil en Informática' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;
}

export class UpdateCareerDto implements UpdateCareerInput {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(16)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMembershipDto implements UpdateMembershipInput {
  @ApiPropertyOptional({ enum: ORG_ROLES })
  @IsOptional()
  @IsIn(ORG_ROLES)
  role?: OrgRole;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  careerId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  studentIdentifier?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
