export class RatingService {
  async createRating(userId: string, ratingData: any) {
    const rating = await prisma.rating.create({ data: { ...ratingData, giverId: userId } });
    await this.updateUserRating(ratingData.receiverId);
    return rating;
  }

  private async updateUserRating(userId: string) {
    const ratings = await prisma.rating.aggregate({
      where: { receiverId: userId },
      _avg: { stars: true },
      _count: true,
    });
    await prisma.user.update({
      where: { id: userId },
      data: { rating: ratings._avg.stars || 0 },
    });
  }

  async getUserRatings(userId: string, pagination: any) {
    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;
    const [ratings, total] = await Promise.all([
      prisma.rating.findMany({
        where: { receiverId: userId },
        skip, take: perPage,
        include: { giver: { select: { id: true, name: true, image: true } } },
      }),
      prisma.rating.count({ where: { receiverId: userId } }),
    ]);
    return { data: ratings, meta: { page, perPage, total, totalPages: Math.ceil(total / perPage), hasMore: page < Math.ceil(total / perPage) } };
  }
}