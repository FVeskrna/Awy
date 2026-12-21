import { beforeEach, describe, expect, it, vi } from 'vitest';

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: () => ({ insert }),
  },
}));

import { assetService } from './assetService';
import { formatAssetPrice } from '../utils/assetUtils';

const asset = { productName: 'Kettle', storeName: '', purchaseDate: '', price: '', currency: 'CZK', warrantyDurationMonths: 0, receiptUrl: '' };

describe('saveAsset', () => {
  beforeEach(() => insert.mockReset().mockResolvedValue({ error: null }));

  it('stores a blank date and price as null', async () => {
    await assetService.saveAsset(asset);
    expect(insert.mock.calls[0][0][0]).toMatchObject({ productName: 'Kettle', purchaseDate: null, price: null });
  });

  it('keeps entered values, including a price of zero', async () => {
    await assetService.saveAsset({ ...asset, purchaseDate: '2026-12-01', price: '0' });
    expect(insert.mock.calls[0][0][0]).toMatchObject({ purchaseDate: '2026-12-01', price: '0' });
  });
});

describe('formatAssetPrice', () => {
  it('shows a dash without a price, and zero as a real price', () => {
    expect(formatAssetPrice(null, 'CZK')).toBe('—');
    expect(formatAssetPrice(0, 'CZK')).toBe('CZK 0.00');
  });
});
