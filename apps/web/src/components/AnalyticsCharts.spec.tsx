import type { OrganizationAnalytics } from '@agora/shared';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AnalyticsCharts } from './AnalyticsCharts';

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 480, height: 240 }}>{children}</div>
    ),
  };
});

const populatedAnalytics: OrganizationAnalytics = {
  organizationId: 'org-1',
  generatedAt: '2026-11-28T00:00:00.000Z',
  kpis: {
    activeMembers: 12,
    careersCount: 3,
    electionsCount: 2,
    totalVotesCast: 9,
    avgElectionParticipationPct: 45,
    assembliesCount: 1,
    quorumReachedRatePct: 100,
    activitiesCount: 1,
    totalActivityRegistrations: 4,
    documentsCount: 2,
    openFeedbackCount: 1,
    mailBroadcastsSent: 1,
  },
  membersByCareer: [
    { careerCode: 'ICI', careerName: 'Ingeniería Civil en Informática', count: 7 },
    { careerCode: 'INFO', careerName: 'Ingeniería en Informática', count: 5 },
  ],
  membersByRole: [
    { role: 'ORG_ADMIN', count: 1 },
    { role: 'STUDENT', count: 11 },
  ],
  electionParticipation: [
    {
      electionId: 'el-1',
      title: 'Consulta Presupuesto',
      status: 'CLOSED',
      receiptsCount: 6,
      eligibleMembers: 12,
      participationPct: 50,
    },
  ],
  assemblyQuorum: [
    {
      assemblyId: 'asm-1',
      title: 'Asamblea Ordinaria',
      status: 'OPEN',
      attendeesCount: 5,
      quorumRequiredCount: 4,
      attendancePct: 41.67,
      quorumPercentage: 30,
      quorumReached: true,
    },
  ],
  feedbackByCategory: [
    { category: 'SUGERENCIA', count: 2 },
    { category: 'BIENESTAR', count: 1 },
  ],
  feedbackByStatus: [
    { status: 'OPEN', count: 1 },
    { status: 'RESOLVED', count: 2 },
  ],
  activityOccupancy: [
    {
      activityId: 'act-1',
      title: 'Taller Docker',
      registrationsCount: 15,
      capacity: 30,
      occupancyPct: 50,
    },
  ],
};

describe('AnalyticsCharts', () => {
  it('renders all 4 analytical chart cards, activity occupancy, and feedback status badges', () => {
    render(<AnalyticsCharts analytics={populatedAnalytics} />);

    expect(screen.getByText('Participación en Votaciones (%)')).toBeInTheDocument();
    expect(screen.getByText('Quórum en Asambleas')).toBeInTheDocument();
    expect(screen.getByText('Miembros Activos por Carrera')).toBeInTheDocument();
    expect(screen.getByText('Feedback Estudiantil por Categoría')).toBeInTheDocument();
    expect(screen.getByText('Ocupación de Actividades')).toBeInTheDocument();
    expect(screen.getByText('OPEN: 1')).toBeInTheDocument();
    expect(screen.getByText('RESOLVED: 2')).toBeInTheDocument();
  });

  it('renders graceful empty states when analytics series are empty', () => {
    render(
      <AnalyticsCharts
        analytics={{
          ...populatedAnalytics,
          membersByCareer: [],
          electionParticipation: [],
          assemblyQuorum: [],
          feedbackByCategory: [],
          feedbackByStatus: [],
          activityOccupancy: [],
        }}
      />,
    );

    expect(
      screen.getByText('Aún no hay votaciones registradas para graficar.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aún no hay asambleas registradas para graficar.')).toBeInTheDocument();
    expect(screen.getByText('Sin miembros activos registrados todavía.')).toBeInTheDocument();
    expect(
      screen.getByText('Sin registros de feedback en este Centro de Estudiantes.'),
    ).toBeInTheDocument();
  });
});
