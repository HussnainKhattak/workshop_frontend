export interface Compatibility {
  make: string;
  models: string[];
  yearFrom: number;
  yearTo: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  brand: string;
  category: string;
  category_id?: number | null;
  parent_category_id?: number | null;
  parent_category_name?: string;
  subCategory?: string;
  price: number;
  oldPrice: number | null;
  inStock: boolean;
  stock_quantity?: number;
  images: string[];
  compatibility: Compatibility;
  slug?: string;
  is_featured?: boolean;
}

