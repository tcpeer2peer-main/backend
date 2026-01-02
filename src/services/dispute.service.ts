export class DisputeService {
  async createDispute(userId: string, disputeData: any) {
    return prisma.dispute.create({
      data: { ...disputeData, reporterId: userId, status: 'OPEN' },
    });
  }

  async resolveDispute(disputeId: string, staffId: string, resolution: string, note?: string) {
    return prisma.dispute.update({
      where: { id: disputeId },
      data: {
        status: 'RESOLVED',
        resolution,
        resolutionNote: note,
        resolvedById: staffId,
        resolvedAt: new Date(),
      },
    });
  }
}