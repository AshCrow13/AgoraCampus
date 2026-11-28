import type { OrganizationAnalytics } from '@agora/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface AnalyticsChartsProps {
  analytics: OrganizationAnalytics;
  primaryColor?: string;
  secondaryColor?: string;
}

const PIE_COLORS = ['#1e3a8a', '#0f766e', '#d97706', '#dc2626', '#7c3aed'];

function truncateLabel(value: string, maxLen = 18): string {
  return value.length > maxLen ? `${value.slice(0, maxLen - 1)}…` : value;
}

export function AnalyticsCharts({
  analytics,
  primaryColor = '#1e3a8a',
  secondaryColor = '#0f766e',
}: AnalyticsChartsProps) {
  const electionData = analytics.electionParticipation.map((item) => ({
    ...item,
    shortTitle: truncateLabel(item.title),
  }));

  const quorumData = analytics.assemblyQuorum.map((item) => ({
    ...item,
    shortTitle: truncateLabel(item.title),
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Participación en Votaciones (%)</CardTitle>
          <CardDescription>
            Porcentaje del padrón activo que emitió voto auditable por elección.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {electionData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={electionData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="shortTitle" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value: unknown) => [`${String(value ?? 0)}%`, 'Participación']}
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.title ?? '')}
                  />
                  <Bar
                    dataKey="participationPct"
                    name="Participación (%)"
                    fill={primaryColor}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Aún no hay votaciones registradas para graficar.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quórum en Asambleas</CardTitle>
          <CardDescription>
            Comparación entre asistentes acreditados por QR y mínimo exigido.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {quorumData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quorumData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="shortTitle" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.title ?? '')}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="attendeesCount"
                    name="Asistentes"
                    fill={secondaryColor}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="quorumRequiredCount"
                    name="Quórum requerido"
                    fill="#94a3b8"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Aún no hay asambleas registradas para graficar.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Miembros Activos por Carrera</CardTitle>
          <CardDescription>
            Distribución del padrón activo entre las carreras configuradas del CEE.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {analytics.membersByCareer.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.membersByCareer}
                  margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="careerCode" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value: unknown) => [String(value ?? 0), 'Miembros']}
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.careerName ?? '')}
                  />
                  <Bar
                    dataKey="count"
                    name="Miembros activos"
                    fill={primaryColor}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Sin miembros activos registrados todavía.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Feedback Estudiantil por Categoría</CardTitle>
          <CardDescription>
            Distribución temática de reportes y estado de atención de la directiva.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {analytics.feedbackByCategory.length > 0 ? (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.feedbackByCategory}
                    dataKey="count"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={72}
                    label
                  >
                    {analytics.feedbackByCategory.map((entry, idx) => (
                      <Cell key={entry.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Sin registros de feedback en este Centro de Estudiantes.
            </p>
          )}

          {analytics.feedbackByStatus.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {analytics.feedbackByStatus.map((item) => (
                <Badge key={item.status} variant="outline">
                  {item.status}: {item.count}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {analytics.activityOccupancy.length > 0 && (
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Ocupación de Actividades</CardTitle>
            <CardDescription>
              Cupos utilizados respecto a la capacidad configurada en las actividades recientes.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {analytics.activityOccupancy.map((activity) => {
              const pct = activity.occupancyPct !== null ? Math.min(100, activity.occupancyPct) : 0;
              return (
                <div key={activity.activityId} className="space-y-1.5 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{activity.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {activity.capacity !== null
                        ? `${activity.registrationsCount}/${activity.capacity} (${activity.occupancyPct ?? 0}%)`
                        : `${activity.registrationsCount} inscritos · Sin límite`}
                    </span>
                  </div>
                  {activity.capacity !== null && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: primaryColor }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
