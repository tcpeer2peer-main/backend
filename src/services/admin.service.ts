import { prisma } from '@/config/database';
import { PaginationParams } from '@/utils/pagination.util';

export class AdminService {
  async getAllUsers(filters: any, pagination: PaginationParams) {
    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: perPage,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count(),
    ]);

    return {
      data: users,
      meta: { page, perPage, total },
    };
  }
  async banUser(userId: string, reason: string, duration: number, permanent: boolean, adminId: string) {
    const banExpiry = permanent ? null : new Date(Date.now() + duration * 24 * 60 * 60 * 1000);
    await prisma.user.update({
      where: { id: userId },
      data: { isBanned: true, banReason: reason, bannedAt: new Date(), bannedBy: adminId, banExpiry },
    });
    await prisma.adminLog.create({
      data: { adminId, action: 'USER_BANNED', targetType: 'User', targetId: userId, details: reason },
    });
  }

  async approveVerification(userId: string, adminId: string) {
    await prisma.user.update({
      where: { id: userId },
      data: { idVerified: true },
    });
    await prisma.adminLog.create({
      data: { adminId, action: 'VERIFICATION_APPROVED', targetType: 'User', targetId: userId },
    });
  }
}