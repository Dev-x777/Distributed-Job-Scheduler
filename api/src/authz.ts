import { prisma } from './db';

export async function userCanAccessProject(userId: string, projectId: string) {
  const member = await prisma.organizationMember.findFirst({
    where: {
      userId,
      organization: {
        projects: {
          some: { id: projectId },
        },
      },
    },
    select: { role: true },
  });

  return Boolean(member);
}

export async function userCanAccessQueue(userId: string, queueId: string) {
  const member = await prisma.organizationMember.findFirst({
    where: {
      userId,
      organization: {
        projects: {
          some: {
            queues: {
              some: { id: queueId },
            },
          },
        },
      },
    },
    select: { role: true },
  });

  return Boolean(member);
}

export async function userCanAccessJob(userId: string, jobId: string) {
  const member = await prisma.organizationMember.findFirst({
    where: {
      userId,
      organization: {
        projects: {
          some: {
            queues: {
              some: {
                jobs: {
                  some: { id: jobId },
                },
              },
            },
          },
        },
      },
    },
    select: { role: true },
  });

  return Boolean(member);
}

export async function requireOrgRole(userId: string, queueId: string, minRole: 'ADMIN' | 'MEMBER') {
  const member = await prisma.organizationMember.findFirst({
    where: {
      userId,
      organization: {
        projects: {
          some: {
            queues: {
              some: { id: queueId },
            },
          },
        },
      },
    },
    select: { role: true },
  });

  if (!member) return false;
  if (minRole === 'ADMIN' && member.role !== 'ADMIN') return false;
  return true;
}
