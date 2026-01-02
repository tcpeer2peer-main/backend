export class LocationService {
  async saveLocation(userId: string, locationData: any) {
    return prisma.savedLocation.create({
      data: { ...locationData, userId },
    });
  }

  async getSavedLocations(userId: string) {
    return prisma.savedLocation.findMany({
      where: { userId },
      orderBy: { isPrimary: 'desc' },
    });
  }
}