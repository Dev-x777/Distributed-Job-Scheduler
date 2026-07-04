const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const userId = 'bb0c0f60-3c90-4aad-b6cb-55200c73c3d6'; // test@integration.com
  const accessibleQueueWhere = {
    project: {
      organization: {
        members: {
          some: { userId },
        },
      },
    },
  };
  const queues = await prisma.queue.findMany({ where: accessibleQueueWhere });
  console.log('Queues for test@integration.com:', queues);
}
check().finally(() => prisma.$disconnect());
