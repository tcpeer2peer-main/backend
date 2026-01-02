export class NotificationService {
  async sendNotification(userId: string, type: string, message: string, data?: any) {
    return prisma.notification.create({
      data: { userId, type, title: type, message, data },
    });
  }

  async getNotifications(userId: string, pagination: any) {
    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        skip, take: perPage,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where: { userId } }),
    ]);
    return { data: notifications, meta: { page, perPage, total, totalPages: Math.ceil(total / perPage), hasMore: page < Math.ceil(total / perPage) } };
  }

  async markAsRead(notificationId: string, userId: string) {
    await prisma.notification.update({
      where: { id: notificationId, userId },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async getUnreadCount(userId: string) {
    return prisma.notification.count({
      where: { userId, isRead: false },
    });
  }
}