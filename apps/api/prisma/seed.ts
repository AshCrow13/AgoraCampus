import { IdentifierType, OrgRole, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'AgoraDemo2026!';

async function seed(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const ceeInf = await prisma.organization.upsert({
    where: { slug: 'cee-inf-uach' },
    update: {
      name: 'CEE Ingeniería Informática — UACh',
      shortName: 'CEE Informática',
      allowedDomains: ['alumnos.uach.cl', 'uach.cl'],
      identifierType: IdentifierType.RUT,
      identifierLabel: 'RUT',
      primaryColor: '#1e3a8a',
      secondaryColor: '#0f766e',
      isActive: true,
    },
    create: {
      slug: 'cee-inf-uach',
      name: 'CEE Ingeniería Informática — UACh',
      shortName: 'CEE Informática',
      allowedDomains: ['alumnos.uach.cl', 'uach.cl'],
      identifierType: IdentifierType.RUT,
      identifierLabel: 'RUT',
      primaryColor: '#1e3a8a',
      secondaryColor: '#0f766e',
      isActive: true,
    },
  });

  const ceeMed = await prisma.organization.upsert({
    where: { slug: 'cee-med-usur' },
    update: {
      name: 'Centro de Estudiantes de Medicina — USur',
      shortName: 'CEE Medicina',
      allowedDomains: ['med.usur.edu', 'usur.edu'],
      identifierType: IdentifierType.MATRICULA,
      identifierLabel: 'N° Matrícula',
      primaryColor: '#991b1b',
      secondaryColor: '#0369a1',
      isActive: true,
    },
    create: {
      slug: 'cee-med-usur',
      name: 'Centro de Estudiantes de Medicina — USur',
      shortName: 'CEE Medicina',
      allowedDomains: ['med.usur.edu', 'usur.edu'],
      identifierType: IdentifierType.MATRICULA,
      identifierLabel: 'N° Matrícula',
      primaryColor: '#991b1b',
      secondaryColor: '#0369a1',
      isActive: true,
    },
  });

  const infCareers = [
    { code: 'ICI', name: 'Ingeniería Civil en Informática' },
    { code: 'INFO', name: 'Ingeniería en Informática' },
    { code: 'DATA', name: 'Licenciatura en Ciencia de Datos' },
  ];

  const medCareers = [
    { code: 'MED', name: 'Medicina' },
    { code: 'ENF', name: 'Enfermería' },
    { code: 'KINE', name: 'Kinesiología' },
  ];

  const careerMap = new Map<string, string>();

  for (const c of infCareers) {
    const career = await prisma.career.upsert({
      where: { organizationId_code: { organizationId: ceeInf.id, code: c.code } },
      update: { name: c.name, isActive: true },
      create: { organizationId: ceeInf.id, code: c.code, name: c.name, isActive: true },
    });
    careerMap.set(`cee-inf-uach:${c.code}`, career.id);
  }

  for (const c of medCareers) {
    const career = await prisma.career.upsert({
      where: { organizationId_code: { organizationId: ceeMed.id, code: c.code } },
      update: { name: c.name, isActive: true },
      create: { organizationId: ceeMed.id, code: c.code, name: c.name, isActive: true },
    });
    careerMap.set(`cee-med-usur:${c.code}`, career.id);
  }

  await prisma.user.upsert({
    where: { email: 'superadmin@agoracampus.dev' },
    update: {
      passwordHash,
      firstName: 'Camila',
      lastName: 'Paredes',
      isSuperAdmin: true,
      isActive: true,
    },
    create: {
      email: 'superadmin@agoracampus.dev',
      passwordHash,
      firstName: 'Camila',
      lastName: 'Paredes',
      isSuperAdmin: true,
      isActive: true,
    },
  });

  const orgUsers: Array<{
    email: string;
    firstName: string;
    lastName: string;
    organizationId: string;
    careerKey: string;
    role: OrgRole;
    studentIdentifier: string;
  }> = [
    {
      email: 'presidencia@alumnos.uach.cl',
      firstName: 'Matías',
      lastName: 'Rojas',
      organizationId: ceeInf.id,
      careerKey: 'cee-inf-uach:ICI',
      role: OrgRole.ORG_ADMIN,
      studentIdentifier: '19.842.115-4',
    },
    {
      email: 'vocalia@alumnos.uach.cl',
      firstName: 'Valentina',
      lastName: 'Soto',
      organizationId: ceeInf.id,
      careerKey: 'cee-inf-uach:INFO',
      role: OrgRole.VOCALIA,
      studentIdentifier: '20.114.920-7',
    },
    {
      email: 'estudiante@alumnos.uach.cl',
      firstName: 'Diego',
      lastName: 'Muñoz',
      organizationId: ceeInf.id,
      careerKey: 'cee-inf-uach:ICI',
      role: OrgRole.STUDENT,
      studentIdentifier: '21.309.442-K',
    },
    {
      email: 'directiva@med.usur.edu',
      firstName: 'Sofía',
      lastName: 'Herrera',
      organizationId: ceeMed.id,
      careerKey: 'cee-med-usur:MED',
      role: OrgRole.ORG_ADMIN,
      studentIdentifier: 'MED-2024-0018',
    },
    {
      email: 'alumno@med.usur.edu',
      firstName: 'Tomás',
      lastName: 'Fuentes',
      organizationId: ceeMed.id,
      careerKey: 'cee-med-usur:ENF',
      role: OrgRole.STUDENT,
      studentIdentifier: 'ENF-2025-0104',
    },
  ];

  for (const item of orgUsers) {
    const user = await prisma.user.upsert({
      where: { email: item.email },
      update: {
        passwordHash,
        firstName: item.firstName,
        lastName: item.lastName,
        isSuperAdmin: false,
        isActive: true,
      },
      create: {
        email: item.email,
        passwordHash,
        firstName: item.firstName,
        lastName: item.lastName,
        isSuperAdmin: false,
        isActive: true,
      },
    });

    await prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: item.organizationId,
          userId: user.id,
        },
      },
      update: {
        careerId: careerMap.get(item.careerKey) ?? null,
        role: item.role,
        studentIdentifier: item.studentIdentifier,
        isActive: true,
      },
      create: {
        organizationId: item.organizationId,
        userId: user.id,
        careerId: careerMap.get(item.careerKey) ?? null,
        role: item.role,
        studentIdentifier: item.studentIdentifier,
        isActive: true,
      },
    });
  }

  console.log('Seed completed: 2 CEE organizations, 6 careers, 6 demo users.');
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
