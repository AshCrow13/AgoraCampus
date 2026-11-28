import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { type CreateMailBroadcastInput, ORG_ROLES, type OrgRole } from '@agora/shared';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateMailBroadcastDto implements CreateMailBroadcastInput {
  @ApiProperty({ example: 'Convocatoria Asamblea General' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  subject: string;

  @ApiProperty({ example: 'Estimada comunidad, les recordamos la asamblea de mañana a las 18:00.' })
  @IsString()
  @MinLength(10)
  @MaxLength(8000)
  bodyText: string;

  @ApiPropertyOptional({ enum: ORG_ROLES, nullable: true })
  @IsOptional()
  @IsIn(ORG_ROLES)
  targetRole?: OrgRole | null;
}
