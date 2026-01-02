import prisma from '@/config/database';
import { OfferNotFoundError, ForbiddenError } from '@/utils/error.util';
import { PaginationParams } from '@/utils/pagination.util';
import DistanceUtil from '@/utils/distance.util';
import { ExchangeRateService } from './exchangeRate.service';

export class OfferService {
  private exchangeRateService: ExchangeRateService;

  constructor() {
    this.exchangeRateService = new ExchangeRateService();
  }

  /**
   * Get all offers
   */
  async getAllOffers(filters: any, pagination: PaginationParams) {
    const { page, perPage, sortBy, sortOrder } = pagination;
    const skip = (page - 1) * perPage;

    const where: any = {
      status: { in: ['ACTIVE', 'MATCHED'] },
    };

    if (filters.haveCurrency) where.haveCurrency = filters.haveCurrency;
    if (filters.wantCurrency) where.wantCurrency = filters.wantCurrency;
    if (filters.country) where.country = filters.country;
    if (filters.city) where.city = filters.city;

    const [offers, total] = await Promise.all([
      prisma.swapOffer.findMany({
        where,
        skip,
        take: perPage,
        orderBy: { [sortBy || 'createdAt']: sortOrder },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              rating: true,
              totalSwaps: true,
              idVerified: true,
            },
          },
        },
      }),
      prisma.swapOffer.count({ where }),
    ]);

    return {
      data: offers,
      meta: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
        hasMore: page < Math.ceil(total / perPage),
      },
    };
  }

  /**
   * Search offers
   */
  async searchOffers(searchParams: any) {
    const {
      haveCurrency,
      wantCurrency,
      minAmount,
      maxAmount,
      country,
      city,
      latitude,
      longitude,
      radius,
      verifiedOnly,
      minTrustScore,
      availableNow,
      sortBy,
      sortOrder,
      page,
      limit,
    } = searchParams;

    const skip = (page - 1) * limit;
    const where: any = { status: 'ACTIVE' };

    if (haveCurrency) where.haveCurrency = haveCurrency;
    if (wantCurrency) where.wantCurrency = wantCurrency;
    if (minAmount) where.haveAmount = { gte: minAmount };
    if (maxAmount) where.haveAmount = { ...where.haveAmount, lte: maxAmount };
    if (country) where.country = country;
    if (city) where.city = city;
    if (verifiedOnly) where.requiresVerifiedUsers = true;
    if (minTrustScore) where.minTrustScore = { gte: minTrustScore };
    if (availableNow) {
      where.availableFrom = { lte: new Date() };
      where.availableUntil = { gte: new Date() };
    }

    // Location filtering
    if (latitude && longitude && radius) {
      const bounds = DistanceUtil.getBoundingBox({ latitude, longitude }, radius);
      where.latitude = { gte: bounds.minLat, lte: bounds.maxLat };
      where.longitude = { gte: bounds.minLng, lte: bounds.maxLng };
    }

    const [offers, total] = await Promise.all([
      prisma.swapOffer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy || 'createdAt']: sortOrder || 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              rating: true,
              idVerified: true,
            },
          },
        },
      }),
      prisma.swapOffer.count({ where }),
    ]);

    // Calculate distance if location provided
    let offersWithDistance = offers;
    if (latitude && longitude) {
      offersWithDistance = offers.map(offer => ({
        ...offer,
        distance: DistanceUtil.calculateDistanceInKm(
          { latitude, longitude },
          { latitude: offer.latitude, longitude: offer.longitude }
        ),
      }));

      if (sortBy === 'distance') {
        offersWithDistance.sort((a, b) => 
          sortOrder === 'asc' ? a.distance - b.distance : b.distance - a.distance
        );
      }
    }

    return {
      data: offersWithDistance,
      meta: {
        page,
        perPage: limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page < Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get nearby offers
   */
  async getNearbyOffers(
    latitude: number,
    longitude: number,
    radiusKm: number,
    haveCurrency?: string,
    wantCurrency?: string
  ) {
    const bounds = DistanceUtil.getBoundingBox({ latitude, longitude }, radiusKm);

    const where: any = {
      status: 'ACTIVE',
      latitude: { gte: bounds.minLat, lte: bounds.maxLat },
      longitude: { gte: bounds.minLng, lte: bounds.maxLng },
    };

    if (haveCurrency) where.haveCurrency = haveCurrency;
    if (wantCurrency) where.wantCurrency = wantCurrency;

    const offers = await prisma.swapOffer.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            rating: true,
            idVerified: true,
          },
        },
      },
    });

    // Filter by actual distance and add distance field
    const nearbyOffers = offers
      .filter(offer =>
        DistanceUtil.isWithinRadius(
          { latitude, longitude },
          { latitude: offer.latitude, longitude: offer.longitude },
          radiusKm
        )
      )
      .map(offer => ({
        ...offer,
        distance: DistanceUtil.calculateDistanceInKm(
          { latitude, longitude },
          { latitude: offer.latitude, longitude: offer.longitude }
        ),
      }))
      .sort((a, b) => a.distance - b.distance);

    return nearbyOffers;
  }

  /**
   * Get featured offers
   */
  async getFeaturedOffers(pagination: PaginationParams) {
    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;

    const [offers, total] = await Promise.all([
      prisma.swapOffer.findMany({
        where: {
          status: 'ACTIVE',
          visibility: 'PUBLIC',
          // Add featured flag if you have one
        },
        skip,
        take: perPage,
        orderBy: { viewCount: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              rating: true,
              idVerified: true,
            },
          },
        },
      }),
      prisma.swapOffer.count({
        where: { status: 'ACTIVE', visibility: 'PUBLIC' },
      }),
    ]);

    return {
      data: offers,
      meta: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
        hasMore: page < Math.ceil(total / perPage),
      },
    };
  }

  /**
   * Get trending offers
   */
  async getTrendingOffers(limit: number) {
    const offers = await prisma.swapOffer.findMany({
      where: {
        status: 'ACTIVE',
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }, // Last 7 days
      },
      take: limit,
      orderBy: [{ viewCount: 'desc' }, { matchCount: 'desc' }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            rating: true,
          },
        },
      },
    });

    return offers;
  }

  /**
   * Get matching offers for user
   */
  async getMatchingOffers(userId: string, pagination: PaginationParams) {
    // Get user's recent offers to find opposite matches
    const userOffers = await prisma.swapOffer.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { haveCurrency: true, wantCurrency: true },
    });

    if (userOffers.length === 0) {
      return {
        data: [],
        meta: { page: 1, perPage: 10, total: 0, totalPages: 0, hasMore: false },
      };
    }

    const { page, perPage } = pagination;
    const skip = (page - 1) * perPage;

    // Find opposite offers
    const matches = userOffers.flatMap(offer => [
      { haveCurrency: offer.wantCurrency, wantCurrency: offer.haveCurrency },
    ]);

    const where = {
      status: 'ACTIVE',
      userId: { not: userId },
      OR: matches,
    };

    const [offers, total] = await Promise.all([
      prisma.swapOffer.findMany({
        where,
        skip,
        take: perPage,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              rating: true,
            },
          },
        },
      }),
      prisma.swapOffer.count({ where }),
    ]);

    return {
      data: offers,
      meta: {
        page,
        perPage,
        total,
        totalPages: Math.ceil(total / perPage),
        hasMore: page < Math.ceil(total / perPage),
      },
    };
  }

  /**
   * Create offer
   */
  async createOffer(userId: string, offerData: any) {
    // Get current exchange rate if not provided
    if (!offerData.exchangeRate) {
      offerData.exchangeRate = await this.exchangeRateService.getRate(
        offerData.haveCurrency,
        offerData.wantCurrency
      );
    }

    // Calculate want amount if not provided
    if (!offerData.wantAmount) {
      offerData.wantAmount = offerData.haveAmount * offerData.exchangeRate;
    }

    const offer = await prisma.swapOffer.create({
      data: {
        ...offerData,
        userId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            rating: true,
          },
        },
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'OFFER_CREATED',
        description: `Created offer: ${offerData.haveAmount} ${offerData.haveCurrency} to ${offerData.wantAmount} ${offerData.wantCurrency}`,
      },
    });

    return offer;
  }

  /**
   * Get offer by ID
   */
  async getOfferById(offerId: string) {
    const offer = await prisma.swapOffer.findUnique({
      where: { id: offerId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            rating: true,
            totalSwaps: true,
            idVerified: true,
          },
        },
      },
    });

    if (!offer) {
      throw new OfferNotFoundError();
    }

    return offer;
  }

  /**
   * Update offer
   */
  async updateOffer(offerId: string, userId: string, updateData: any) {
    // Check ownership
    const offer = await prisma.swapOffer.findUnique({
      where: { id: offerId },
      select: { userId: true },
    });

    if (!offer) {
      throw new OfferNotFoundError();
    }

    if (offer.userId !== userId) {
      throw new ForbiddenError();
    }

    const updatedOffer = await prisma.swapOffer.update({
      where: { id: offerId },
      data: updateData,
    });

    await prisma.activityLog.create({
      data: {
        userId,
        action: 'OFFER_UPDATED',
        description: `Updated offer ${offerId}`,
      },
    });

    return updatedOffer;
  }

  /**
   * Delete offer
   */
  async deleteOffer(offerId: string, userId: string) {
    const offer = await prisma.swapOffer.findUnique({
      where: { id: offerId },
      select: { userId: true },
    });

    if (!offer) {
      throw new OfferNotFoundError();
    }

    if (offer.userId !== userId) {
      throw new ForbiddenError();
    }

    await prisma.swapOffer.delete({
      where: { id: offerId },
    });

    await prisma.activityLog.create({
      data: {
        userId,
        action: 'OFFER_DELETED',
        description: `Deleted offer ${offerId}`,
      },
    });
  }

  /**
   * Pause offer
   */
  async pauseOffer(offerId: string, userId: string) {
    return this.updateOffer(offerId, userId, { status: 'PAUSED' });
  }

  /**
   * Resume offer
   */
  async resumeOffer(offerId: string, userId: string) {
    return this.updateOffer(offerId, userId, { status: 'ACTIVE' });
  }

  /**
   * Boost offer
   */
  async boostOffer(offerId: string, userId: string, duration: number) {
    // Implement boost logic (premium feature)
    return this.updateOffer(offerId, userId, {
      boostedUntil: new Date(Date.now() + duration * 60 * 60 * 1000),
    });
  }

  /**
   * Feature offer
   */
  async featureOffer(offerId: string, userId: string, duration: number) {
    return this.updateOffer(offerId, userId, {
      featuredUntil: new Date(Date.now() + duration * 60 * 60 * 1000),
    });
  }

  /**
   * Get offer matches
   */
  async getOfferMatches(offerId: string, userId: string) {
    const offer = await this.getOfferById(offerId);

    if (offer.userId !== userId) {
      throw new ForbiddenError();
    }

    const matches = await prisma.swapOffer.findMany({
      where: {
        status: 'ACTIVE',
        haveCurrency: offer.wantCurrency,
        wantCurrency: offer.haveCurrency,
        userId: { not: userId },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            rating: true,
          },
        },
      },
    });

    return matches;
  }

  /**
   * Increment view count
   */
  async incrementViewCount(offerId: string) {
    await prisma.swapOffer.update({
      where: { id: offerId },
      data: { viewCount: { increment: 1 } },
    });
  }

  /**
   * Get offer analytics
   */
  async getOfferAnalytics(offerId: string, userId: string) {
    const offer = await prisma.swapOffer.findUnique({
      where: { id: offerId },
      select: {
        userId: true,
        viewCount: true,
        matchCount: true,
        createdAt: true,
      },
    });

    if (!offer) {
      throw new OfferNotFoundError();
    }

    if (offer.userId !== userId) {
      throw new ForbiddenError();
    }

    const swapsCount = await prisma.swap.count({
      where: { offerId },
    });

    return {
      views: offer.viewCount,
      matches: offer.matchCount,
      swaps: swapsCount,
      daysActive: Math.floor(
        (Date.now() - offer.createdAt.getTime()) / (1000 * 60 * 60 * 24)
      ),
    };
  }

  /**
   * Report offer
   */
  async reportOffer(
    offerId: string,
    userId: string,
    reason: string,
    description: string
  ) {
    await prisma.report.create({
      data: {
        reporterId: userId,
        targetType: 'OFFER',
        targetId: offerId,
        reason,
        description,
      },
    });
  }
}

