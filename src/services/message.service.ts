export class MessageService {
  async sendMessage(userId: string, swapId: string, content: string, type = 'TEXT') {
    return prisma.message.create({
      data: { swapId, senderId: userId, content, messageType: type },
    });
  }

  async getSwapMessages(swapId: string, userId: string, pagination: any) {
    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;
    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { swapId },
        skip, take: perPage,
        orderBy: { createdAt: 'desc' },
        include: { sender: { select: { id: true, name: true, image: true } } },
      }),
      prisma.message.count({ where: { swapId } }),
    ]);
    return { data: messages, meta: { page, perPage, total, totalPages: Math.ceil(total / perPage), hasMore: page < Math.ceil(total / perPage) } };
  }

  async markAsRead(messageId: string, userId: string) {
    await prisma.message.updateMany({
      where: { id: messageId, NOT: { senderId: userId } },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async getUnreadCount(userId: string) {
    return prisma.message.count({
      where: {
        swap: { OR: [{ initiatorId: userId }, { receiverId: userId }] },
        senderId: { not: userId },
        isRead: false,
      },
    });
  }
}