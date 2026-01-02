
import axios from 'axios';
import redisClient from '@/config/redis';
import { config } from '@/config/env';

export class ExchangeRateService {
  private cacheExpiry = 3600; // 1 hour

  async getRate(from: string, to: string): Promise<number> {
    const cacheKey = `rate:${from}:${to}`;
    
    // Check cache
    const cached = await redisClient.get<number>(cacheKey);
    if (cached) return cached;

    // Fetch from API
    const url = `${config.exchangeRate.apiUrl}/${from}`;
    const response = await axios.get(url);
    const rate = response.data.rates[to];

    // Cache result
    await redisClient.set(cacheKey, rate, this.cacheExpiry);

    // Store in database
    await prisma.exchangeRateSnapshot.create({
      data: {
        fromCurrency: from,
        toCurrency: to,
        rate,
      },
    });

    return rate;
  }
}