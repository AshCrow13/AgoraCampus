import { ApiProperty } from '@nestjs/swagger';
import {
  type CreateFeedbackInput,
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackStatus,
  type RespondFeedbackInput,
} from '@agora/shared';
import { IsBoolean, IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateFeedbackDto implements CreateFeedbackInput {
  @ApiProperty({ enum: FEEDBACK_CATEGORIES, default: 'SUGERENCIA' })
  @IsIn(FEEDBACK_CATEGORIES)
  category: FeedbackCategory = 'SUGERENCIA';

  @ApiProperty({ example: 'Mejora de enchufes en biblioteca' })
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  subject: string;

  @ApiProperty({ example: 'Faltan alargadores o puntos de carga en el segundo piso.' })
  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  message: string;

  @ApiProperty({ default: true })
  @IsBoolean()
  isAnonymous: boolean = true;
}

export class RespondFeedbackDto implements RespondFeedbackInput {
  @ApiProperty({ enum: FEEDBACK_STATUSES, example: 'IN_REVIEW' })
  @IsIn(FEEDBACK_STATUSES)
  status: FeedbackStatus;

  @ApiProperty({ example: 'Ya elevamos la solicitud a administración del campus.' })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  adminResponse: string;
}
