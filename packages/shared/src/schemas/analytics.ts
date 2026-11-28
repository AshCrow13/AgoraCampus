import { z } from 'zod';

import { orgRoleSchema } from '../enums/roles.js';
import { assemblyStatusSchema } from './assembly.js';
import { feedbackCategorySchema, feedbackStatusSchema } from './community.js';
import { electionStatusSchema } from './election.js';

export const analyticsKpisSchema = z.object({
  activeMembers: z.number().int().nonnegative(),
  careersCount: z.number().int().nonnegative(),
  electionsCount: z.number().int().nonnegative(),
  totalVotesCast: z.number().int().nonnegative(),
  avgElectionParticipationPct: z.number().nonnegative(),
  assembliesCount: z.number().int().nonnegative(),
  quorumReachedRatePct: z.number().nonnegative(),
  activitiesCount: z.number().int().nonnegative(),
  totalActivityRegistrations: z.number().int().nonnegative(),
  documentsCount: z.number().int().nonnegative(),
  openFeedbackCount: z.number().int().nonnegative(),
  mailBroadcastsSent: z.number().int().nonnegative(),
});

export const organizationAnalyticsSchema = z.object({
  organizationId: z.string(),
  generatedAt: z.string(),
  kpis: analyticsKpisSchema,
  membersByCareer: z.array(
    z.object({
      careerCode: z.string(),
      careerName: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
  membersByRole: z.array(
    z.object({
      role: orgRoleSchema,
      count: z.number().int().nonnegative(),
    }),
  ),
  electionParticipation: z.array(
    z.object({
      electionId: z.string(),
      title: z.string(),
      status: electionStatusSchema,
      receiptsCount: z.number().int().nonnegative(),
      eligibleMembers: z.number().int().nonnegative(),
      participationPct: z.number().nonnegative(),
    }),
  ),
  assemblyQuorum: z.array(
    z.object({
      assemblyId: z.string(),
      title: z.string(),
      status: assemblyStatusSchema,
      attendeesCount: z.number().int().nonnegative(),
      quorumRequiredCount: z.number().int().nonnegative(),
      attendancePct: z.number().nonnegative(),
      quorumPercentage: z.number().nonnegative(),
      quorumReached: z.boolean(),
    }),
  ),
  feedbackByCategory: z.array(
    z.object({
      category: feedbackCategorySchema,
      count: z.number().int().nonnegative(),
    }),
  ),
  feedbackByStatus: z.array(
    z.object({
      status: feedbackStatusSchema,
      count: z.number().int().nonnegative(),
    }),
  ),
  activityOccupancy: z.array(
    z.object({
      activityId: z.string(),
      title: z.string(),
      registrationsCount: z.number().int().nonnegative(),
      capacity: z.number().int().nullable(),
      occupancyPct: z.number().nonnegative().nullable(),
    }),
  ),
});

export type OrganizationAnalytics = z.infer<typeof organizationAnalyticsSchema>;
