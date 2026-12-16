"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  AdminPlusIcon,
  AdminSearchIcon,
  AdminEditIcon,
  AdminTrashIcon,
  AdminCloseIcon,
  AdminAlertIcon,
  AdminCheckIcon,
  AdminChevronDownIcon,
} from '../../components/admin/AdminIcons';
import {
  AdminProduct,
  PREDEFINED_BRANDS,
  PREDEFINED_CATEGORIES,
} from '../../components/admin/adminData';
import {
  createProduct,
  updateProduct as apiUpdateProduct,
  deleteProduct as apiDeleteProduct,
  fetchAdminProducts,
  fetchCategories,
  fetchBrands,
  uploadMedia,
  encodeImageSeoTitle,
  resolveMediaUrl,
  attachProductImage,
  clearProductImages,
  type ApiProductListItem,
  type ApiProductDetail,
  type ApiCategory,
  type ApiBrand,
} from '@/lib/api';
import AdminGuard from '@/app/components/admin/AdminGuard';
import AdminDeleteModal from '@/app/components/admin/AdminDeleteModal';

// ── Helpers ────────────────────────────────────────────────────────────────

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_SIZE_MB = 10;

function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return `"${file.name}" is not a valid image. Please select a JPG, PNG, WebP, or GIF file.`;
  }
  if (file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
    return `Image is too large (max ${MAX_IMAGE_SIZE_MB} MB). Please choose a smaller file.`;
  }
  return null;
}

/** Parse FastAPI / Pydantic validation errors into clean user-facing field messages. */
function parseApiErrors(errMessage: string): { fieldErrors: Record<string, string>; generalError: string | null } {
  const fieldErrors: Record<string, string> = {};
  let generalError: string | null = null;

  try {
    let parsed: any;
    try {
      parsed = JSON.parse(errMessage);
    } catch {
      // not direct json string
    }

    if (Array.isArray(parsed)) {
      parsed.forEach((item: any) => {
        const loc = Array.isArray(item.loc) ? item.loc.join('.') : '';
        const msg = item.msg || '';

        if (loc.includes('price')) {
          fieldErrors.price = 'Please enter a valid price greater than 0.';
        } else if (loc.includes('stock_quantity') || loc.includes('stock')) {
          fieldErrors.stock = 'Stock quantity cannot be negative.';
        } else if (loc.includes('name')) {
          fieldErrors.name = 'Please provide a valid part title.';
        } else if (loc.includes('sku')) {
          fieldErrors.sku = 'SKU is already in use or invalid.';
        } else if (loc.includes('warranty_info') || loc.includes('warranty')) {
          fieldErrors.warranty = 'Please enter a valid warranty description.';
        } else if (loc.includes('description')) {
          fieldErrors.description = 'Description is invalid or too long.';
        } else {
          generalError = generalError ? `${generalError} ${msg}` : msg;
        }
      });
    } else if (parsed && typeof parsed === 'object') {
      if (typeof parsed.detail === 'string') {
        generalError = parsed.detail;
      } else if (Array.isArray(parsed.detail)) {
        return parseApiErrors(JSON.stringify(parsed.detail));
      } else {
        generalError = "An unexpected error occurred. Please try again.";
      }
    } else {
      generalError = errMessage;
    }
  } catch {
    generalError = errMessage;
  }

  // Friendly translation of common backend string messages
  if (generalError) {
    if (generalError.toLowerCase().includes('already exists') && generalError.toLowerCase().includes('sku')) {
      fieldErrors.sku = 'A product with this SKU already exists. Please choose a different SKU.';
      generalError = null;
    } else if (generalError.includes('Failed to fetch') || generalError.includes('NetworkError') || generalError.includes('Load failed')) {
      generalError = 'Unable to connect to the server. Please check your internet connection.';
    } else if (generalError.startsWith('HTTP 500')) {
      generalError = 'A temporary server error occurred. Please try again.';
    }
  }

  return { fieldErrors, generalError };
}

/** Convert a FastAPI product to the AdminProduct shape used by the UI table. */
function apiToAdminProduct(
  p: ApiProductListItem | ApiProductDetail,
  categoryMap?: Map<number, string>,
  brandMap?: Map<number, string>
): AdminProduct {
  const detail = p as ApiProductDetail;

  // Priority 1: product_images table records (absolute Cloudinary URLs)
  let images: string[] = p.images.map((img) => resolveMediaUrl(img.url));

  // Priority 2: legacy seo_title embedding (for products created before image attachment)
  if (images.length === 0 && detail.seo_title?.startsWith('__productimg::')) {
    const url = detail.seo_title.slice('__productimg::'.length).trim();
    if (url) images = [resolveMediaUrl(url)];
  }

  if (images.length === 0) images = [];

  const categoryName =
    p.category?.name ||
    (p.category_id != null ? categoryMap?.get(p.category_id) : '') ||
    '';
  const brandName =
    p.brand?.name ||
    (p.brand_id != null ? brandMap?.get(p.brand_id) : '') ||
    '';

  return {
    id: String(p.id),
    name: p.name,
    slug: p.slug,
    partNumber: p.sku,
    sku: p.sku,
    oemNumber: '',
    brand: brandName,
    category: categoryName,
    subCategory: '',
    price: parseFloat(p.price),
    costPrice: 0,
    stock: p.stock_quantity,
    lowStockThreshold: 5,
    condition: 'Brand New',
    warranty: detail.warranty_info ?? '',
    status: p.is_published ? 'Published' : 'Draft',
    featured: p.is_featured,
    images,
    description: detail.description ?? '',
    specifications: {},
    fitment: [],
  };
}

// ── Custom Dropdown Component ──────────────────────────────────────────────

interface SearchableSelectProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: string[];
  placeholder?: string;
}

function SearchableSelect({ label, value, onChange, options, placeholder = "Select..." }: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:border-slate-500 text-left cursor-pointer transition-colors"
      >
        <span className={value ? "text-slate-800 font-medium" : "text-slate-400"}>
          {value || placeholder}
        </span>
        <AdminChevronDownIcon className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-50 max-h-56 overflow-y-auto py-1">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setIsOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2 text-sm transition-colors cursor-pointer flex items-center justify-between ${
                value === opt
                  ? "bg-slate-100 font-semibold text-slate-900"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span>{opt}</span>
              {value === opt && <AdminCheckIcon className="w-4 h-4 text-slate-900" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────

function AdminSparePartsContent() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [dbCategories, setDbCategories] = useState<ApiCategory[]>([]);
  const [dbBrands, setDbBrands] = useState<ApiBrand[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>(PREDEFINED_BRANDS);
  const [availableCategories, setAvailableCategories] = useState<string[]>(PREDEFINED_CATEGORIES);

  const [loadingList, setLoadingList] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveGeneralError, setSaveGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);

  // In-app Delete Confirmation Modal state
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    productId: string | null;
    productName: string;
  }>({
    isOpen: false,
    productId: null,
    productName: '',
  });
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [deleteSuccessMessage, setDeleteSuccessMessage] = useState<string | null>(null);

  // ── Image upload state ─────────────────────────────────────────────────
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Form state ─────────────────────────────────────────────────────────
  const [formData, setFormData] = useState<Partial<AdminProduct>>({
    name: '',
    slug: '',
    partNumber: '',
    sku: '',
    oemNumber: '',
    brand: PREDEFINED_BRANDS[0],
    category: PREDEFINED_CATEGORIES[0],
    subCategory: '',
    price: 0,
    stock: 10,
    lowStockThreshold: 5,
    condition: 'Brand New',
    warranty: '1 Year',
    status: 'Published',
    featured: false,
    images: [],
    description: '',
    fitment: ['Universal'],
  });

  // ── Load products and taxonomies from the database on mount ───────────
  const loadTaxonomies = useCallback(async () => {
    try {
      const [cats, brs] = await Promise.allSettled([fetchCategories(), fetchBrands()]);
      let loadedCats: ApiCategory[] = [];
      let loadedBrands: ApiBrand[] = [];

      if (cats.status === 'fulfilled' && cats.value.length > 0) {
        loadedCats = cats.value;
        setDbCategories(cats.value);
        const catNames = cats.value.map((c) => c.name);
        setAvailableCategories(catNames);
      }
      if (brs.status === 'fulfilled' && brs.value.length > 0) {
        loadedBrands = brs.value;
        setDbBrands(brs.value);
        const brNames = brs.value.map((b) => b.name);
        setAvailableBrands(brNames);
      }
      return { loadedCats, loadedBrands };
    } catch {
      return { loadedCats: [], loadedBrands: [] };
    }
  }, []);

  const loadProducts = useCallback(async (catMap?: Map<number, string>, brMap?: Map<number, string>) => {
    setLoadingList(true);
    try {
      const data = await fetchAdminProducts();
      setProducts(data.items.map((p) => apiToAdminProduct(p, catMap, brMap)));
    } catch (err) {
      console.error('[Admin Spare Parts] Failed to load products:', err);
      setProducts([]);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const { loadedCats, loadedBrands } = await loadTaxonomies();
      const catMap = new Map((loadedCats || []).map((c) => [c.id, c.name]));
      const brMap = new Map((loadedBrands || []).map((b) => [b.id, b.name]));
      await loadProducts(catMap, brMap);
    };
    init();
  }, [loadProducts, loadTaxonomies]);

  // Clear specific field error as user types
  const clearFieldError = (fieldName: string) => {
    if (fieldErrors[fieldName]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
    if (saveGeneralError) setSaveGeneralError(null);
  };

  // ── Image handlers ─────────────────────────────────────────────────────

  function applyImageFile(file: File) {
    const err = validateImageFile(file);
    if (err) {
      setImageError(err);
      setImageFile(null);
      setImagePreviewUrl(null);
      return;
    }
    setImageError(null);
    clearFieldError('image');
    setImageFile(file);
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImagePreviewUrl(URL.createObjectURL(file));
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) applyImageFile(file);
    e.target.value = '';
  }

  function handleRemoveImage() {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
    setImageError(null);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setIsDragOver(true);
  }

  function handleDragLeave() {
    setIsDragOver(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) applyImageFile(file);
  }

  // ── Modal open helpers ─────────────────────────────────────────────────

  const resetImageState = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
    setImageError(null);
  };

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setSaveGeneralError(null);
    setFieldErrors({});
    setSaveSuccess(false);
    resetImageState();
    setFormData({
      name: '',
      slug: '',
      partNumber: '',
      sku: `SKU-${Math.floor(100 + Math.random() * 900)}`,
      oemNumber: '',
      brand: availableBrands[0] || 'Toyota',
      category: availableCategories[0] || 'Engine Parts',
      subCategory: '',
      price: 0,
      stock: 10,
      lowStockThreshold: 5,
      condition: 'Brand New',
      warranty: '1 Year',
      status: 'Published',
      featured: false,
      images: [],
      description: '',
      fitment: ['Toyota Corolla (2014-2022)'],
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (product: AdminProduct) => {
    setEditingProduct(product);
    setSaveGeneralError(null);
    setFieldErrors({});
    setSaveSuccess(false);
    resetImageState();
    if (product.images[0]) {
      setImagePreviewUrl(product.images[0]);
    }
    setFormData({ ...product });
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetImageState();
    setFieldErrors({});
    setSaveGeneralError(null);
  };

  // ── Delete ─────────────────────────────────────────────────────────────

  const handlePromptDelete = (part: AdminProduct) => {
    setDeleteModal({
      isOpen: true,
      productId: part.id,
      productName: part.name,
    });
    setSaveGeneralError(null);
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteModal.productId) return;
    const id = deleteModal.productId;
    const name = deleteModal.productName;
    setIsDeletingProduct(true);
    setSaveGeneralError(null);
    const numericId = parseInt(id, 10);
    if (!isNaN(numericId)) {
      try {
        await apiDeleteProduct(numericId);
      } catch (err: any) {
        console.error('[Admin] Delete failed:', err);
        setSaveGeneralError(err?.message || 'Failed to delete the product. Please try again.');
        setIsDeletingProduct(false);
        return;
      }
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    window.dispatchEvent(new Event('products-updated'));
    setIsDeletingProduct(false);
    setDeleteModal({ isOpen: false, productId: null, productName: '' });
    setDeleteSuccessMessage(`Spare part "${name}" was successfully removed.`);
    setTimeout(() => setDeleteSuccessMessage(null), 4000);
  };

  // ── Save (Create / Update) ─────────────────────────────────────────────

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();

    // Client-side validation checks
    const errors: Record<string, string> = {};
    if (!formData.name?.trim()) {
      errors.name = 'Please enter a part title.';
    }
    if (formData.price === undefined || formData.price === null || isNaN(Number(formData.price)) || Number(formData.price) <= 0) {
      errors.price = 'Please enter a valid price greater than 0.';
    }
    if (formData.stock !== undefined && Number(formData.stock) < 0) {
      errors.stock = 'Stock quantity cannot be negative.';
    }
    if (imageError) {
      errors.image = imageError;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSaveGeneralError(null);
    setIsSaving(true);

    try {
      // ── Step 1: Upload image if a new file was selected ─────────────────
      let uploadedImageUrl: string | null = null;

      if (imageFile) {
        try {
          const media = await uploadMedia(imageFile);
          uploadedImageUrl = media.url; // absolute Cloudinary URL
        } catch (mediaErr: any) {
          setIsSaving(false);
          setImageError('Image upload failed. Please try another image file.');
          return;
        }
      } else if (editingProduct && editingProduct.images[0] && !imagePreviewUrl?.startsWith('blob:')) {
        uploadedImageUrl = editingProduct.images[0];
      }

      // ── Step 2: Build the product payload ──────────────────────────────
      const isPublished = formData.status === 'Published';
      const sku = formData.sku || formData.partNumber || `SKU-${Date.now()}`;

      // Resolve category_id and brand_id from database records
      const matchedCat = dbCategories.find(
        (c) => c.name.toLowerCase() === formData.category?.toLowerCase()
      );
      const matchedBrand = dbBrands.find(
        (b) => b.name.toLowerCase() === formData.brand?.toLowerCase()
      );

      const payload = {
        name: formData.name!.trim(),
        sku: sku.trim(),
        price: Number(formData.price),
        sale_price: null,
        stock_quantity: Number(formData.stock) >= 0 ? Number(formData.stock) : 0,
        description: formData.description || null,
        short_description: null,
        warranty_info: formData.warranty || null,
        is_published: isPublished,
        is_featured: !!formData.featured,
        is_bestseller: false,
        category_id: matchedCat ? matchedCat.id : null,
        brand_id: matchedBrand ? matchedBrand.id : null,
        specifications: null,
        // Keep seo_title encoding as a legacy fallback for old records only
        seo_title: null,
      };

      // ── Step 3: Create or Update ────────────────────────────────────────
      let savedProduct: ApiProductDetail;
      if (editingProduct) {
        const numericId = parseInt(editingProduct.id, 10);
        if (isNaN(numericId)) {
          setSaveGeneralError('Cannot update this product listing. Please refresh the page and try again.');
          setIsSaving(false);
          return;
        }
        savedProduct = await apiUpdateProduct(numericId, payload);
      } else {
        savedProduct = await createProduct(payload);
      }

      // ── Step 4: Attach image to product_images table ───────────────────
      // If a new image was uploaded, replace all existing images with the new one.
      // If editing and no new image selected, preserve existing images.
      if (imageFile && uploadedImageUrl) {
        try {
          const numericId = parseInt(savedProduct.id as unknown as string, 10) || savedProduct.id as unknown as number;
          // Clear existing images then attach the new one
          await clearProductImages(Number(savedProduct.id ?? numericId));
          await attachProductImage(Number(savedProduct.id ?? numericId), uploadedImageUrl, true);
          // Refresh the product detail to get updated images[]
          savedProduct = {
            ...savedProduct,
            images: [{ id: 0, url: uploadedImageUrl, alt_text: null, sort_order: 0, is_primary: true }],
          };
        } catch (imgErr) {
          // Non-fatal: product is saved, image attachment failed
          console.warn('[Admin] Image attachment failed:', imgErr);
        }
      }

      // Update local state with the saved product (including updated images)
      const catMap = new Map(dbCategories.map((c) => [c.id, c.name]));
      const brMap = new Map(dbBrands.map((b) => [b.id, b.name]));
      const adminProduct = apiToAdminProduct(savedProduct, catMap, brMap);

      if (editingProduct) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProduct.id ? adminProduct : p))
        );
      } else {
        setProducts((prev) => [adminProduct, ...prev]);
      }

      setSaveSuccess(true);
      window.dispatchEvent(new Event('products-updated'));

      setTimeout(() => {
        setIsModalOpen(false);
        setSaveSuccess(false);
        resetImageState();
      }, 800);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'An error occurred while saving the product.';
      const { fieldErrors: parsedFields, generalError: parsedGeneral } = parseApiErrors(rawMsg);

      if (Object.keys(parsedFields).length > 0) {
        setFieldErrors(parsedFields);
      }
      if (parsedGeneral) {
        setSaveGeneralError(parsedGeneral);
      } else if (Object.keys(parsedFields).length === 0) {
        setSaveGeneralError('Unable to save spare part. Please verify the information entered and try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  // ── Filtered products ──────────────────────────────────────────────────

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.partNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat =
      selectedCategory === 'All' ||
      p.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchesBrand =
      selectedBrand === 'All' ||
      p.brand.toLowerCase() === selectedBrand.toLowerCase();
    const matchesStatus =
      selectedStatus === 'All' || p.status === selectedStatus;
    return matchesSearch && matchesCat && matchesBrand && matchesStatus;
  });

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Spare Parts Catalog</h1>
          <p className="text-sm text-slate-500 mt-1">Manage workshop replacement parts, OEM numbers, pricing, and fitment.</p>
        </div>
        <button
          onClick={handleOpenAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
        >
          <AdminPlusIcon className="w-4 h-4" />
          <span>Add Spare Part</span>
        </button>
      </div>

      {deleteSuccessMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-sm animate-in fade-in">
          <AdminCheckIcon className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{deleteSuccessMessage}</span>
        </div>
      )}
      {saveGeneralError && !isModalOpen && !deleteModal.isOpen && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-3 text-rose-800 text-sm animate-in fade-in">
          <AdminAlertIcon className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{saveGeneralError}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between shadow-xs">
        <div className="relative w-full md:w-80">
          <AdminSearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search part name, OEM, or SKU..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-400 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden text-slate-700 cursor-pointer"
          >
            <option value="All">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden text-slate-700 cursor-pointer"
          >
            <option value="All">All Brands</option>
            {availableBrands.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden text-slate-700 cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>

          <span className="text-xs font-medium text-slate-500 ml-auto md:ml-0">
            {filteredProducts.length} items found
          </span>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">Product & SKU</th>
                <th className="px-5 py-3.5">Brand / Category</th>
                <th className="px-5 py-3.5">Price</th>
                <th className="px-5 py-3.5">Stock</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingList ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                    Loading spare parts…
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                    No spare parts matching your filters.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((part) => (
                  <tr key={part.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {part.images[0] ? (
                            <img
                              src={part.images[0]}
                              alt={part.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <span className="text-[9px] font-bold text-slate-400">PARTS</span>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 leading-snug">{part.name}</p>
                          <p className="text-xs text-slate-400 font-mono mt-0.5">
                            Part #: {part.partNumber} &bull; SKU: {part.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{part.brand || '—'}</div>
                      <div className="text-xs text-slate-400">{part.category || '—'}</div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">
                        PKR {part.price.toLocaleString()}
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        part.stock <= 0
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : part.stock <= part.lowStockThreshold
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {part.stock <= 0 ? 'Out of stock' : `${part.stock} in stock`}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        part.status === 'Published'
                          ? 'bg-slate-900 text-white'
                          : part.status === 'Draft'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {part.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => handleOpenEditModal(part)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          title="Edit"
                        >
                          <AdminEditIcon className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handlePromptDelete(part)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <AdminTrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full border border-slate-200 shadow-2xl overflow-hidden my-8">
            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct ? 'Edit Spare Part Listing' : 'Add New Spare Part'}
              </h2>
              <button
                onClick={handleCloseModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <AdminCloseIcon className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">

              {/* ── Section 1: Identification ── */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">1. Identification &amp; Names</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Part Title *</label>
                    <input
                      type="text"
                      value={formData.name || ''}
                      onChange={(e) => {
                        setFormData({ ...formData, name: e.target.value });
                        clearFieldError('name');
                      }}
                      placeholder="e.g. Ceramic Front Brake Pads Set"
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-hidden ${
                        fieldErrors.name
                          ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:border-slate-500'
                      }`}
                    />
                    {fieldErrors.name && (
                      <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Part Number</label>
                    <input
                      type="text"
                      value={formData.partNumber || ''}
                      onChange={(e) => setFormData({ ...formData, partNumber: e.target.value })}
                      placeholder="e.g. BP-TY-092"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:border-slate-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">SKU Code</label>
                    <input
                      type="text"
                      value={formData.sku || ''}
                      onChange={(e) => {
                        setFormData({ ...formData, sku: e.target.value });
                        clearFieldError('sku');
                      }}
                      placeholder="e.g. SKU-BRK-001"
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-hidden font-mono ${
                        fieldErrors.sku
                          ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:border-slate-500'
                      }`}
                    />
                    {fieldErrors.sku && (
                      <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.sku}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">OEM Cross-Reference</label>
                    <input
                      type="text"
                      value={formData.oemNumber || ''}
                      onChange={(e) => setFormData({ ...formData, oemNumber: e.target.value })}
                      placeholder="e.g. 04465-02220"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden focus:border-slate-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Condition</label>
                    <select
                      value={formData.condition || 'Brand New'}
                      onChange={(e) => setFormData({ ...formData, condition: e.target.value as any })}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden cursor-pointer"
                    >
                      <option value="Brand New">Brand New</option>
                      <option value="OEM">OEM Genuine</option>
                      <option value="Refurbished">Refurbished</option>
                      <option value="Aftermarket">Aftermarket</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* ── Section 2: Category & Brand ── */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">2. Category &amp; Brand</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <SearchableSelect
                    label="Brand"
                    value={formData.brand || availableBrands[0]}
                    onChange={(val) => setFormData({ ...formData, brand: val })}
                    options={availableBrands}
                    placeholder="Select Brand"
                  />

                  <SearchableSelect
                    label="Category"
                    value={formData.category || availableCategories[0]}
                    onChange={(val) => setFormData({ ...formData, category: val })}
                    options={availableCategories}
                    placeholder="Select Category"
                  />

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Subcategory</label>
                    <input
                      type="text"
                      value={formData.subCategory || ''}
                      onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                      placeholder="e.g. Front Pads"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* ── Section 3: Pricing & Inventory ── */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">3. Pricing &amp; Inventory</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Price (PKR) *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.price !== undefined && !Number.isNaN(formData.price) ? formData.price : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData({ ...formData, price: val === '' ? ('' as unknown as number) : parseFloat(val) });
                        clearFieldError('price');
                      }}
                      placeholder="e.g. 45.00"
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-hidden ${
                        fieldErrors.price
                          ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:border-slate-500'
                      }`}
                    />
                    {fieldErrors.price && (
                      <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.price}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Current Stock *</label>
                    <input
                      type="number"
                      value={formData.stock !== undefined && !Number.isNaN(formData.stock) ? formData.stock : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData({ ...formData, stock: val === '' ? ('' as unknown as number) : parseInt(val, 10) });
                        clearFieldError('stock');
                      }}
                      placeholder="e.g. 10"
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-hidden ${
                        fieldErrors.stock
                          ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:border-slate-500'
                      }`}
                    />
                    {fieldErrors.stock && (
                      <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.stock}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Section 4: Product Image ── */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">4. Product Image</h3>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                  onChange={handleFileInputChange}
                  className="sr-only"
                  aria-label="Upload product image"
                />

                {imagePreviewUrl ? (
                  <div className="flex items-start gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="w-24 h-24 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-white">
                      <img
                        src={imagePreviewUrl}
                        alt="Product preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      {imageFile ? (
                        <>
                          <p className="text-sm font-medium text-slate-800 truncate">{imageFile.name}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {(imageFile.size / 1024 / 1024).toFixed(2)} MB &bull; {imageFile.type}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm font-medium text-slate-800">Current product image</p>
                      )}
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          Change Image
                        </button>
                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          className="px-3 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center justify-center gap-2 px-4 py-8 rounded-xl border-2 border-dashed cursor-pointer transition-colors ${
                      isDragOver
                        ? 'border-slate-500 bg-slate-100'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                    <div className="text-center">
                      <p className="text-sm font-semibold text-slate-700">
                        Click to upload or drag &amp; drop
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        JPG, PNG, WebP, GIF &bull; Max {MAX_IMAGE_SIZE_MB} MB
                      </p>
                    </div>
                  </div>
                )}

                {imageError && (
                  <div className="flex items-start gap-2 mt-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    <AdminAlertIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{imageError}</span>
                  </div>
                )}
              </div>

              {/* ── Section 5: Description & Warranty ── */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">5. Description &amp; Warranty</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Product Description</label>
                    <textarea
                      rows={3}
                      value={formData.description || ''}
                      onChange={(e) => {
                        setFormData({ ...formData, description: e.target.value });
                        clearFieldError('description');
                      }}
                      placeholder="Detailed automotive specifications, materials, and benefits..."
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-hidden ${
                        fieldErrors.description
                          ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:border-slate-500'
                      }`}
                    />
                    {fieldErrors.description && (
                      <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.description}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty Term</label>
                      <input
                        type="text"
                        value={formData.warranty || ''}
                        onChange={(e) => {
                          setFormData({ ...formData, warranty: e.target.value });
                          clearFieldError('warranty');
                        }}
                        placeholder="e.g. 1 Year / 20,000 km"
                        className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-hidden ${
                          fieldErrors.warranty
                            ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                            : 'border-slate-200 focus:border-slate-500'
                        }`}
                      />
                      {fieldErrors.warranty && (
                        <p className="mt-1 text-xs text-rose-600 font-medium">{fieldErrors.warranty}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Publish Status</label>
                      <select
                        value={formData.status || 'Published'}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden cursor-pointer"
                      >
                        <option value="Published">Published</option>
                        <option value="Draft">Draft</option>
                        <option value="Out of Stock">Out of Stock</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Modal footer ── */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                {saveGeneralError && (
                  <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm animate-in fade-in">
                    <AdminAlertIcon className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{saveGeneralError}</span>
                  </div>
                )}
                {saveSuccess && (
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm animate-in fade-in">
                    <AdminCheckIcon className="w-4 h-4 shrink-0" />
                    <span>Spare part listing saved successfully!</span>
                  </div>
                )}
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={isSaving}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 shadow-xs disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSaving
                      ? imageFile
                        ? 'Uploading image…'
                        : 'Saving…'
                      : editingProduct
                      ? 'Update Part'
                      : 'Save & Publish Part'}
                  </button>
                </div>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      <AdminDeleteModal
        isOpen={deleteModal.isOpen}
        title="Delete Spare Part?"
        message="Are you sure you want to delete this spare part item? This action cannot be undone."
        itemName={deleteModal.productName}
        confirmLabel="Delete Item"
        cancelLabel="Cancel"
        isDeleting={isDeletingProduct}
        onConfirm={handleConfirmDeleteProduct}
        onClose={() => !isDeletingProduct && setDeleteModal({ isOpen: false, productId: null, productName: '' })}
      />
    </div>
  );
}

export default function AdminSparePartsPage() {
  return (
    <AdminGuard>
      <AdminSparePartsContent />
    </AdminGuard>
  );
}
