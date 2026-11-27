import type { DemoAccount } from '@agora/shared';

export const REFRESH_TOKEN_COOKIE_NAME = 'agora_refresh_token';

export const DEMO_PASSWORD = 'AgoraDemo2026!';

export function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/i.exec(duration.trim());
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }

  const amount = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * (multipliers[unit] ?? 24 * 60 * 60 * 1000);
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Presidencia CEE Informática',
    description: 'Administra carreras, miembros y configuración del CEE',
    email: 'presidencia@alumnos.uach.cl',
    password: DEMO_PASSWORD,
    roleLabel: 'ORG_ADMIN',
    organizationSlug: 'cee-inf-uach',
    organizationName: 'CEE Informática — UACh',
    primaryColor: '#1e3a8a',
  },
  {
    label: 'Vocalía CEE Informática',
    description: 'Acceso de gestión intermedia y lectura de padrón',
    email: 'vocalia@alumnos.uach.cl',
    password: DEMO_PASSWORD,
    roleLabel: 'VOCALIA',
    organizationSlug: 'cee-inf-uach',
    organizationName: 'CEE Informática — UACh',
    primaryColor: '#1e3a8a',
  },
  {
    label: 'Estudiante CEE Informática',
    description: 'Vista estudiantil regular dentro de CEE Informática',
    email: 'estudiante@alumnos.uach.cl',
    password: DEMO_PASSWORD,
    roleLabel: 'STUDENT',
    organizationSlug: 'cee-inf-uach',
    organizationName: 'CEE Informática — UACh',
    primaryColor: '#1e3a8a',
  },
  {
    label: 'Directiva CEE Medicina',
    description: 'Administra carreras, miembros y matrícula en CEE Medicina',
    email: 'directiva@med.usur.edu',
    password: DEMO_PASSWORD,
    roleLabel: 'ORG_ADMIN',
    organizationSlug: 'cee-med-usur',
    organizationName: 'CEE Medicina — USur',
    primaryColor: '#991b1b',
  },
  {
    label: 'Estudiante CEE Medicina',
    description: 'Vista estudiantil regular en CEE Medicina',
    email: 'alumno@med.usur.edu',
    password: DEMO_PASSWORD,
    roleLabel: 'STUDENT',
    organizationSlug: 'cee-med-usur',
    organizationName: 'CEE Medicina — USur',
    primaryColor: '#991b1b',
  },
  {
    label: 'Super Administrador SaaS',
    description: 'Control global multi-tenant para crear y supervisar CEE',
    email: 'superadmin@agoracampus.dev',
    password: DEMO_PASSWORD,
    roleLabel: 'SUPER_ADMIN',
    organizationSlug: null,
    organizationName: 'Plataforma Agora Campus',
    primaryColor: '#0f766e',
  },
];
