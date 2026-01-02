import prisma from '@/config/database';
import { NotificationService } from './notification.service';

export class SwapService {
  private notificationService = new NotificationService();

  async getUserSwaps(userId: string, pagination: any) {
    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;
    const [swaps, total] = await Promise.all([
      prisma.swap.findMany({
        where: { OR: [{ initiatorId: userId }, { receiverId: userId }] },
        skip, take: perPage,
        orderBy: { createdAt: 'desc' },
        include: { offer: true, initiator: true, receiver: true },
      }),
      prisma.swap.count({ where: { OR: [{ initiatorId: userId }, { receiverId: userId }] } }),
    ]);
    return { data: swaps, meta: { page, perPage, total, totalPages: Math.ceil(total / perPage), hasMore: page < Math.ceil(total / perPage) } };
  }

  async getActiveSwaps(userId: string) {
    return prisma.swap.findMany({
      where: {
        OR: [{ initiatorId: userId }, { receiverId: userId }],
        status: { in: ['PENDING', 'AGREED', 'IN_PROGRESS'] },
      },
      include: { offer: true, initiator: true, receiver: true },
    });
  }

  async initiateSwap(userId: string, offerId: string, message?: string) {
    const offer = await prisma.swapOffer.findUnique({ where: { id: offerId } });
    if (!offer) throw new Error('Offer not found');

    const swap = await prisma.swap.create({
      data: {
        initiatorId: userId,
        receiverId: offer.userId,
        offerId,
        initiatorGivesCurrency: offer.wantCurrency,
        initiatorGivesAmount: offer.wantAmount,
        receiverGivesCurrency: offer.haveCurrency,
        receiverGivesAmount: offer.haveAmount,
        agreedExchangeRate: offer.exchangeRate,
        status: 'PENDING',
      },
    });

    await this.notificationService.sendNotification(offer.userId, 'SWAP_REQUEST', 'New swap request');
    return swap;
  }

  async acceptSwap(swapId: string, userId: string) {
    return prisma.swap.update({
      where: { id: swapId, receiverId: userId },
      data: { status: 'AGREED' },
    });
  }

  async confirmSent(swapId: string, userId: string) {
    const swap = await prisma.swap.findUnique({ where: { id: swapId } });
    if (swap?.initiatorId === userId) {
      await prisma.swap.update({
        where: { id: swapId },
        data: { initiatorSentConfirmed: true, initiatorSentAt: new Date() },
      });
    } else {
      await prisma.swap.update({
        where: { id: swapId },
        data: { receiverSentConfirmed: true, receiverSentAt: new Date() },
      });
    }
    return this.checkSwapCompletion(swapId);
  }

  async confirmReceived(swapId: string, userId: string, rating?: number, comment?: string) {
    const swap = await prisma.swap.findUnique({ where: { id: swapId } });
    if (swap?.initiatorId === userId) {
      await prisma.swap.update({
        where: { id: swapId },
        data: { initiatorReceivedConfirmed: true, initiatorReceivedAt: new Date() },
      });
    } else {
      await prisma.swap.update({
        where: { id: swapId },
        data: { receiverReceivedConfirmed: true, receiverReceivedAt: new Date() },
      });
    }
    return this.checkSwapCompletion(swapId);
  }

  private async checkSwapCompletion(swapId: string) {
    const swap = await prisma.swap.findUnique({ where: { id: swapId } });
    if (swap?.initiatorReceivedConfirmed && swap?.receiverReceivedConfirmed) {
      return this.completeSwap(swapId);
    }
    return swap;
  }

  async completeSwap(swapId: string) {
    const swap = await prisma.swap.update({
      where: { id: swapId },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    // Update user stats
    await Promise.all([
      prisma.user.update({
        where: { id: swap.initiatorId },
        data: { totalSwaps: { increment: 1 }, successfulSwaps: { increment: 1 } },
      }),
      prisma.user.update({
        where: { id: swap.receiverId },
        data: { totalSwaps: { increment: 1 }, successfulSwaps: { increment: 1 } },
      }),
    ]);

    return swap;
  }

  async cancelSwap(swapId: string, userId: string, reason: string) {
    return prisma.swap.update({
      where: { id: swapId },
      data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledBy: userId, cancellationReason: reason },
    });
  }
}