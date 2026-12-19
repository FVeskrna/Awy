export interface GiftIdea {
  id: string;
  description: string;
  link: string;
  price: number | null;
  currency: string;
  createdAt: string;
}

// One "table" of ideas: a person the user is collecting gift ideas for.
export interface GiftRecipient {
  id: string;
  name: string;
  createdAt: string;
  /** yyyy-MM-dd; null/undefined = not set. */
  birthday?: string | null;
  ideas: GiftIdea[];
}

export const GIFT_CURRENCIES = ['USD', 'EUR', 'CZK', 'GBP'] as const;
