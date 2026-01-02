import prisma from '@/config/database';
import { HelpersUtil } from '@/utils/helpers.util';

export class ReferralService {
  async generateReferralCode(userId: string) {
    const code = HelpersUtil.generateReferralCode();
    // Store in user or create referral record
    return code;
  }

  async applyReferralCode(userId: string, code: string) {
    // Find referrer and create referral relationship
    const referrer = await prisma.user.findFirst({
      where: { referralCode: code },
    });
    
    if (referrer) {
      await prisma.referral.create({
        data: {
          referrerId: referrer.id,
          referredId: userId,
          code,
          status: 'PENDING',
        },
      });
    }
  }

  async getMyReferralCode(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { referralCode: true },
    });
    return user?.referralCode;
  }

  async getReferralStats(userId: string) {
    const stats = await prisma.referral.groupBy({
      by: ['status'],
      where: { referrerId: userId },
      _count: true,
    });
    return stats;
  }

  async getReferredUsers(userId: string) {
    const referrals = await prisma.referral.findMany({
      where: { referrerId: userId },
      include: {
        referred: {
          select: { id: true, name: true, email: true, createdAt: true },
        },
      },
    });
    return referrals;
  }

  async validateReferralCode(code: string): Promise<boolean> {
    const user = await prisma.user.findFirst({
      where: { referralCode: code },
    });
    return !!user;
  }
}
