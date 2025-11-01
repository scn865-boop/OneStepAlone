import { NextRequest } from 'next/server';
import { handleScraper } from '@/helpers/scraperHelper';
import { scraperApiClient } from '@/services/scraperApiClient';

const scraperType = 'dice';

export async function POST(request: NextRequest) {
  return handleScraper(request, scraperType, scraperApiClient.runDice);
}
