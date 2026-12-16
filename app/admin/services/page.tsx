"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  AdminPlusIcon,
  AdminEditIcon,
  AdminTrashIcon,
  AdminCloseIcon,
  AdminSearchIcon,
  AdminAlertIcon,
  AdminCheckIcon,
} from '../../components/admin/AdminIcons';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminDeleteModal from '../../components/admin/AdminDeleteModal';
import {
  fetchAdminServices,
  fetchServiceCategories,
  createService,
  updateService,
  deleteService,
  createServiceCategory,
  uploadMedia,
  getServiceImageUrl,
  type ApiServiceListItem,
  type ApiServiceCategory,
  type ServiceCreatePayload,
  type ServiceUpdatePayload,
} from '@/lib/api';

type Placement = 'HOME' | 'ALL_SERVICES';
type AdminPlacementFilter = 'ALL' | 'HOME' | 'ALL_SERVICES';

interface ServiceFormState {
  name: string;
  category_id: number | null;
  categoryName: string;
  price: string | number;
  duration: string;
  status: 'Active' | 'Paused';
  description: string;
  symptoms: string;
  warranty: string;
  placement: Placement;
  primary_image_url: string;
  rating: string | number;
  reviews_count: string | number;
  features: string; // newline-separated list
}

const DEFAULT_FORM: ServiceFormState = {
  name: '',
  category_id: null,
  categoryName: 'Routine Care',
  price: '',
  duration: '',
  status: 'Active',
  description: '',
  symptoms: '',
  warranty: '',
  placement: 'HOME',
  primary_image_url: '',
  rating: 4.5,
  reviews_count: 0,
  features: '',
};

export default function AdminServicesPage() {
  const [services, setServices] = useState<ApiServiceListItem[]>([]);
  const [categories, setCategories] = useState<ApiServiceCategory[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ApiServiceListItem | null>(null);
  const [formData, setFormData] = useState<ServiceFormState>(DEFAULT_FORM);

  // Image upload state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // In-app Delete Confirmation Modal state
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    serviceId: number | null;
    serviceName: string;
  }>({
    isOpen: false,
    serviceId: null,
    serviceName: '',
  });
  const [isDeleting, setIsDeleting] = useState(false);
  const [placementFilter, setPlacementFilter] = useState<AdminPlacementFilter>('ALL');

  const loadData = useCallback(async (filter: AdminPlacementFilter = placementFilter) => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const [fetchedServices, fetchedCategories] = await Promise.all([
        fetchAdminServices({
          placement: filter === 'ALL' ? undefined : filter,
        }),
        fetchServiceCategories(),
      ]);
      setServices(fetchedServices || []);
      setCategories(fetchedCategories || []);
    } catch (err: any) {
      console.error('Error fetching admin services:', err);
      setErrorMessage(err?.message || 'Failed to load workshop services from database.');
    } finally {
      setIsLoading(false);
    }
  }, [placementFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectFilter = (filter: AdminPlacementFilter) => {
    setPlacementFilter(filter);
    loadData(filter);
  };

  const resetImageState = () => {
    setImageFile(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenAdd = () => {
    setEditingService(null);
    const initialCatId = categories.length > 0 ? categories[0].id : null;
    const initialCatName = categories.length > 0 ? categories[0].name : 'Routine Care';
    const targetPlacement: Placement = placementFilter === 'ALL_SERVICES' ? 'ALL_SERVICES' : 'HOME';
    setFormData({
      ...DEFAULT_FORM,
      category_id: initialCatId,
      categoryName: initialCatName,
      placement: targetPlacement,
    });
    resetImageState();
    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (srv: ApiServiceListItem) => {
    setEditingService(srv);
    const srvPlacement = (srv.placement === 'ALL_SERVICES' ? 'ALL_SERVICES' : 'HOME') as Placement;
    const resolvedImg = getServiceImageUrl(srv) || '';
    setFormData({
      name: srv.name || '',
      category_id: srv.category_id || (srv.category ? srv.category.id : null),
      categoryName: srv.category?.name || 'Routine Care',
      price: srv.starting_price ? Number(srv.starting_price) : '',
      duration: srv.estimated_duration || '',
      status: srv.is_published ? 'Active' : 'Paused',
      description: srv.short_description || '',
      symptoms: srv.symptoms_addressed || '',
      warranty: srv.warranty_info || '',
      placement: srvPlacement,
      primary_image_url: resolvedImg,
      rating: srv.rating != null ? Number(srv.rating) : 4.5,
      reviews_count: srv.reviews_count != null ? Number(srv.reviews_count) : 0,
      features: srv.features || '',
    });
    // Show existing image preview
    if (resolvedImg) {
      setImagePreviewUrl(resolvedImg);
    } else {
      setImagePreviewUrl(null);
    }
    setImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const handleOpenDelete = (srv: ApiServiceListItem) => {
    setDeleteModal({
      isOpen: true,
      serviceId: srv.id,
      serviceName: srv.name,
    });
    setErrorMessage(null);
  };

  const handleConfirmDelete = async () => {
    if (deleteModal.serviceId === null) return;
    try {
      setIsDeleting(true);
      setErrorMessage(null);
      await deleteService(deleteModal.serviceId);
      const deletedName = deleteModal.serviceName;
      setDeleteModal({ isOpen: false, serviceId: null, serviceName: '' });
      setSuccessMessage(`Service "${deletedName}" was deleted successfully.`);
      setTimeout(() => setSuccessMessage(null), 4000);
      await loadData(placementFilter);
    } catch (err: any) {
      console.error('Failed to delete service:', err);
      setErrorMessage(err?.message || 'Failed to delete service.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreviewUrl(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    resetImageState();
    setFormData((prev) => ({ ...prev, primary_image_url: '' }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      setIsSaving(true);
      setErrorMessage(null);

      let targetCategoryId = formData.category_id;

      if (!targetCategoryId && formData.categoryName.trim()) {
        const found = categories.find(
          (c) => c.name.toLowerCase() === formData.categoryName.trim().toLowerCase()
        );
        if (found) {
          targetCategoryId = found.id;
        } else {
          const createdCat = await createServiceCategory(formData.categoryName.trim());
          targetCategoryId = createdCat.id;
        }
      }

      // Upload image if a new file was selected
      let finalImageUrl = formData.primary_image_url || null;
      if (imageFile) {
        setIsUploadingImage(true);
        try {
          const uploadResult = await uploadMedia(imageFile);
          finalImageUrl = uploadResult.url;
        } finally {
          setIsUploadingImage(false);
        }
      }

      const numericPrice = formData.price !== '' ? Number(formData.price) : null;
      const numericRating = formData.rating !== '' ? Number(formData.rating) : 4.5;
      const numericReviews = formData.reviews_count !== '' ? Number(formData.reviews_count) : 0;

      const basePayload: ServiceCreatePayload = {
        name: formData.name.trim(),
        category_id: targetCategoryId,
        starting_price: numericPrice,
        estimated_duration: formData.duration.trim() || null,
        short_description: formData.description.trim() || null,
        warranty_info: formData.warranty.trim() || null,
        symptoms_addressed: formData.symptoms.trim() || null,
        is_published: formData.status === 'Active',
        placement: formData.placement,
        primary_image_url: finalImageUrl,
        image_url: finalImageUrl,
        image: finalImageUrl,
        rating: formData.placement === 'ALL_SERVICES' ? (numericRating ?? 4.5) : 4.5,
        reviews_count: formData.placement === 'ALL_SERVICES' ? (numericReviews ?? 0) : 0,
        features: formData.placement === 'ALL_SERVICES' ? (formData.features.trim() || null) : null,
      };

      if (editingService) {
        const updatePayload: ServiceUpdatePayload = {
          ...basePayload,
          is_featured: formData.placement === 'HOME',
        };
        await updateService(editingService.id, updatePayload);
      } else {
        const createPayload: ServiceCreatePayload = {
          ...basePayload,
          is_featured: formData.placement === 'HOME',
        };
        await createService(createPayload);
      }

      await loadData(placementFilter);
      setIsModalOpen(false);
      resetImageState();
      setSuccessMessage(
        editingService
          ? `Service "${formData.name.trim()}" was updated successfully.`
          : `Service "${formData.name.trim()}" was created successfully.`
      );
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      console.error('Failed to save service:', err);
      setErrorMessage(err?.message || 'An error occurred while saving the service.');
    } finally {
      setIsSaving(false);
    }
  };

  const filtered = services.filter((s) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const nameMatch = s.name ? s.name.toLowerCase().includes(q) : false;
    const catMatch = s.category?.name ? s.category.name.toLowerCase().includes(q) : false;
    const descMatch = s.short_description ? s.short_description.toLowerCase().includes(q) : false;
    const symptomsMatch = s.symptoms_addressed ? s.symptoms_addressed.toLowerCase().includes(q) : false;
    return nameMatch || catMatch || descMatch || symptomsMatch;
  });

  return (
    <AdminGuard>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Workshop Services</h1>
            <p className="text-sm text-slate-500 mt-1">
              Configure diagnostic packages, labor rates, repair steps, and service warranties.
            </p>
          </div>
          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          >
            <AdminPlusIcon className="w-4 h-4" />
            <span>Add New Service</span>
          </button>
        </div>

        {errorMessage && !isModalOpen && !deleteModal.isOpen && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-3 text-rose-800 text-sm">
            <AdminAlertIcon className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-sm">
            <AdminCheckIcon className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          {/* Three-option Filter Control: View All | Home Page | Service Page */}
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={() => handleSelectFilter('ALL')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                placementFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              View All
            </button>
            <button
              type="button"
              onClick={() => handleSelectFilter('HOME')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                placementFilter === 'HOME'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              Home Page
            </button>
            <button
              type="button"
              onClick={() => handleSelectFilter('ALL_SERVICES')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                placementFilter === 'ALL_SERVICES'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              Service Page
            </button>
          </div>

          {/* Search Input & Count */}
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-80">
              <AdminSearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search service name, category, or description..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:bg-white text-slate-900"
              />
            </div>
            <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
              {isLoading ? 'Loading...' : `${filtered.length} services`}
            </span>
          </div>
        </div>

        {/* Services List Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div
                key={`sk-${i}`}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs animate-pulse h-52 flex flex-col justify-between"
              >
                <div>
                  <div className="h-4 w-20 bg-slate-200 rounded-md mb-2" />
                  <div className="h-6 w-3/4 bg-slate-200 rounded-md mb-2" />
                  <div className="h-4 w-full bg-slate-100 rounded-md" />
                </div>
                <div className="h-8 w-full bg-slate-100 rounded-md" />
              </div>
            ))
          ) : filtered.length === 0 ? (
            <div className="col-span-full py-12 text-center text-slate-400 bg-white border border-slate-200 rounded-xl">
              {search ? 'No workshop services match your search query.' : 'No workshop service packages configured yet.'}
            </div>
          ) : (
            filtered.map((srv) => {
              const srvImg = getServiceImageUrl(srv);
              return (
                <div
                  key={srv.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {srv.category?.name || 'General Maintenance'}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {/* Placement badge */}
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                            srv.placement === 'ALL_SERVICES'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-violet-50 text-violet-700 border-violet-200'
                          }`}
                        >
                          {srv.placement === 'ALL_SERVICES' ? 'All Services' : 'Home Page'}
                        </span>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                            srv.is_published
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {srv.is_published ? 'Active' : 'Paused'}
                        </span>
                      </div>
                    </div>

                    {/* Service Image for Service Page / services with uploaded media */}
                    {srvImg ? (
                      <div className="relative w-full h-40 rounded-lg overflow-hidden mt-3 mb-2 bg-slate-100 border border-slate-200">
                        <img
                          src={srvImg}
                          alt={srv.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </div>
                    ) : srv.placement === 'ALL_SERVICES' ? (
                      <div className="w-full h-24 rounded-lg bg-slate-50 border border-dashed border-slate-200 mt-3 mb-2 flex flex-col items-center justify-center text-xs text-slate-400">
                        <span>No image uploaded</span>
                      </div>
                    ) : null}

                    <h3 className="font-bold text-slate-900 text-base mt-2">{srv.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {srv.short_description || 'No description provided.'}
                    </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 block">Est. Duration</span>
                      <span className="font-semibold text-slate-800">
                        {srv.estimated_duration || 'Standard'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Starting Price</span>
                      <span className="font-bold text-slate-900">
                        PKR {Number(srv.starting_price || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {srv.warranty_info && (
                    <div className="mt-3 text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <span className="font-medium text-slate-700">Warranty:</span> {srv.warranty_info}
                    </div>
                  )}

                  {srv.symptoms_addressed && (
                    <div className="mt-2 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-600">Specs / Scope:</span>{' '}
                      {srv.symptoms_addressed}
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    onClick={() => handleOpenEdit(srv)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                    title="Edit Service"
                  >
                    <AdminEditIcon className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleOpenDelete(srv)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                    title="Delete Service"
                  >
                    <AdminTrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
        </div>

        {/* Add / Edit Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-xl overflow-hidden my-6">
              {/* Modal Header with Placement Toggle */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
                <h2 className="text-base font-bold text-slate-900">
                  {editingService ? 'Edit Workshop Service' : 'Add New Service Offering'}
                </h2>
                <div className="flex items-center gap-3">
                  {/* Placement Segmented Toggle */}
                  <div className="flex border border-slate-200 rounded-lg overflow-hidden text-xs font-semibold shadow-xs">
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, placement: 'HOME' }))}
                      className={`px-3 py-1.5 transition-colors cursor-pointer ${
                        formData.placement === 'HOME'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Home Page
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, placement: 'ALL_SERVICES' }))}
                      className={`px-3 py-1.5 transition-colors border-l border-slate-200 cursor-pointer ${
                        formData.placement === 'ALL_SERVICES'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Service Page
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setIsModalOpen(false); resetImageState(); }}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <AdminCloseIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-rose-800 text-xs">
                  <AdminAlertIcon className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                {/* Service Title — always shown */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Starter Motor Diagnostics & Rebuild"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                  />
                </div>

                {/* Category & Status — always shown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={formData.category_id || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const num = val ? Number(val) : null;
                        const cat = categories.find((c) => c.id === num);
                        setFormData({
                          ...formData,
                          category_id: num,
                          categoryName: cat ? cat.name : formData.categoryName,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Service Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({ ...formData, status: e.target.value as 'Active' | 'Paused' })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                    >
                      <option value="Active">Active / Published</option>
                      <option value="Paused">Paused / Draft</option>
                    </select>
                  </div>
                </div>

                {/* Description — always shown */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Description</label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Detail scope of work, labor steps, and customer vehicle safety checks..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                  />
                </div>

                {/* Scope & Specs — always shown */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Scope &amp; Technical Specs (Displayed on Cards)
                  </label>
                  <input
                    type="text"
                    value={formData.symptoms}
                    onChange={(e) => setFormData({ ...formData, symptoms: e.target.value })}
                    placeholder="e.g. Pads & Rotors · Fluid Flush"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                  />
                </div>

                {/* Duration & Warranty — always shown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Duration</label>
                    <input
                      type="text"
                      value={formData.duration}
                      onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                      placeholder="e.g. 1.5 hours"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty Term</label>
                    <input
                      type="text"
                      value={formData.warranty}
                      onChange={(e) => setFormData({ ...formData, warranty: e.target.value })}
                      placeholder="e.g. 6 Months / 10,000 km"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                    />
                  </div>
                </div>

                {/* ── ALL_SERVICES extra fields ── */}
                {formData.placement === 'ALL_SERVICES' && (
                  <>
                    {/* Divider */}
                    <div className="border-t border-slate-100 pt-2">
                      <span className="text-[11px] font-bold text-blue-600 uppercase tracking-widest">
                        Service Page Fields
                      </span>
                    </div>

                    {/* Image Upload */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Service Image *
                      </label>
                      {imagePreviewUrl ? (
                        <div className="relative w-full h-36 rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imagePreviewUrl}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="absolute top-2 right-2 p-1 bg-white border border-slate-200 rounded-full text-slate-500 hover:text-rose-600 shadow-xs"
                            title="Remove image"
                          >
                            <AdminCloseIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full h-28 border-2 border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-slate-400 transition-colors bg-slate-50"
                        >
                          <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <span className="text-xs text-slate-500">Click to upload image</span>
                          <span className="text-[10px] text-slate-400">JPG, PNG, WebP — max 5 MB</span>
                        </div>
                      )}
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*"
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </div>

                    {/* Starting Price PKR */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Starting Price (PKR) *
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        required={formData.placement === 'ALL_SERVICES'}
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        placeholder="e.g. 3500"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                      />
                    </div>

                    {/* Rating & Reviews */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Rating (0–5)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="5"
                          value={formData.rating}
                          onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
                          placeholder="e.g. 4.9"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Reviews Count</label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={formData.reviews_count}
                          onChange={(e) => setFormData({ ...formData, reviews_count: e.target.value })}
                          placeholder="e.g. 312"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                        />
                      </div>
                    </div>

                    {/* Features */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Key Features (one per line, first 2 shown on card)
                      </label>
                      <textarea
                        rows={3}
                        value={formData.features}
                        onChange={(e) => setFormData({ ...formData, features: e.target.value })}
                        placeholder={"Computerized bench testing\nArmature rewinding & solenoid repair\n6-month written warranty"}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden font-mono text-xs"
                      />
                    </div>
                  </>
                )}

                {/* HOME-only price (optional) */}
                {formData.placement === 'HOME' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Starting Labor Fee (PKR) — optional
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      placeholder="e.g. 2500"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-hidden"
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => { setIsModalOpen(false); resetImageState(); }}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isUploadingImage}
                    className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {isUploadingImage ? 'Uploading image...' : isSaving ? 'Saving...' : 'Save Service'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        <AdminDeleteModal
          isOpen={deleteModal.isOpen}
          title="Delete Workshop Service?"
          message="Are you sure you want to delete this workshop service offering? This action cannot be undone."
          itemName={deleteModal.serviceName}
          confirmLabel="Delete Service"
          cancelLabel="Cancel"
          isDeleting={isDeleting}
          onConfirm={handleConfirmDelete}
          onClose={() => !isDeleting && setDeleteModal({ isOpen: false, serviceId: null, serviceName: '' })}
        />
      </div>
    </AdminGuard>
  );
}
