"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import AdminGuard from "../../components/admin/AdminGuard";
import AdminDeleteModal from "../../components/admin/AdminDeleteModal";
import {
  AdminPlusIcon,
  AdminEditIcon,
  AdminTrashIcon,
  AdminCloseIcon,
  AdminSearchIcon,
  AdminAlertIcon,
  AdminCheckIcon,
  AdminWrenchIcon,
  AdminUploadIcon,
} from "../../components/admin/AdminIcons";
import {
  fetchAdminWorkshopBays,
  createWorkshopBay,
  updateWorkshopBay,
  deleteWorkshopBay,
  uploadMedia,
  type ApiWorkshopBay,
  type WorkshopBayCreatePayload,
  type WorkshopBayUpdatePayload,
} from "@/lib/api";

interface WorkshopBayFormState {
  bay_number: string;
  title: string;
  category: string;
  description: string;
  image_url: string;
  equipment: string;
  lead_technician: string;
  sort_order: number;
  is_active: boolean;
}

const emptyFormState: WorkshopBayFormState = {
  bay_number: "",
  title: "",
  category: "",
  description: "",
  image_url: "",
  equipment: "",
  lead_technician: "",
  sort_order: 1,
  is_active: true,
};

export default function AdminWorkshopsPage() {
  const [bays, setBays] = useState<ApiWorkshopBay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Notifications
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBayId, setEditingBayId] = useState<number | null>(null);
  const [formData, setFormData] = useState<WorkshopBayFormState>(emptyFormState);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Image Upload State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete Modal
  const [deleteModalState, setDeleteModalState] = useState<{
    isOpen: boolean;
    bay: ApiWorkshopBay | null;
    isDeleting: boolean;
  }>({
    isOpen: false,
    bay: null,
    isDeleting: false,
  });

  const loadBays = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const data = await fetchAdminWorkshopBays();
      setBays(data || []);
    } catch (err) {
      console.error("Failed to load workshop bays:", err);
      setErrorMessage("Could not load workshop cards from server.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBays();
  }, [loadBays]);

  // Open modal for Adding
  const handleOpenAdd = () => {
    setEditingBayId(null);
    setFormData({
      ...emptyFormState,
      bay_number: `Bay 0${bays.length + 1}`,
      sort_order: 0,
    });
    setImageFile(null);
    setImagePreview("");
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Open modal for Editing
  const handleOpenEdit = (bay: ApiWorkshopBay) => {
    setEditingBayId(bay.id);
    setFormData({
      bay_number: bay.bay_number,
      title: bay.title,
      category: bay.category || "",
      description: bay.description,
      image_url: bay.image_url || "",
      equipment: bay.equipment || "",
      lead_technician: bay.lead_technician || "",
      sort_order: bay.sort_order,
      is_active: bay.is_active,
    });
    setImageFile(null);
    setImagePreview(bay.image_url || "");
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSaving || isUploadingImage) return;
    setIsModalOpen(false);
    setEditingBayId(null);
    setImageFile(null);
    setImagePreview("");
    setFormErrors({});
  };

  // Image Selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Form Validation
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.bay_number.trim()) {
      errors.bay_number = "Bay number/label is required (e.g. 'Bay 01').";
    }
    if (!formData.title.trim()) {
      errors.title = "Card title is required.";
    }
    if (!formData.description.trim()) {
      errors.description = "Card description is required.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Save (Create or Update)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setIsSaving(true);
      setErrorMessage(null);

      // Upload image to Cloudinary if a new file was chosen
      let finalImageUrl = formData.image_url.trim() || null;
      if (imageFile) {
        setIsUploadingImage(true);
        try {
          const uploadResult = await uploadMedia(imageFile);
          finalImageUrl = uploadResult.url;
        } catch (uploadErr) {
          console.error("Image upload failed:", uploadErr);
          setFormErrors((prev) => ({
            ...prev,
            image: "Failed to upload image. Please try again with a valid photo.",
          }));
          setIsSaving(false);
          setIsUploadingImage(false);
          return;
        } finally {
          setIsUploadingImage(false);
        }
      }

      if (editingBayId !== null) {
        // Update existing (position preserved by creation date)
        const updatePayload: WorkshopBayUpdatePayload = {
          bay_number: formData.bay_number.trim(),
          title: formData.title.trim(),
          category: formData.category.trim() || null,
          description: formData.description.trim(),
          image_url: finalImageUrl,
          equipment: formData.equipment.trim() || null,
          lead_technician: formData.lead_technician.trim() || null,
          is_active: formData.is_active,
        };
        await updateWorkshopBay(editingBayId, updatePayload);
        setSuccessMessage(`Workshop bay "${formData.title}" updated successfully.`);
      } else {
        // Create new (automatically positioned first)
        const createPayload: WorkshopBayCreatePayload = {
          bay_number: formData.bay_number.trim(),
          title: formData.title.trim(),
          category: formData.category.trim() || null,
          description: formData.description.trim(),
          image_url: finalImageUrl,
          equipment: formData.equipment.trim() || null,
          lead_technician: formData.lead_technician.trim() || null,
          is_active: formData.is_active,
        };
        await createWorkshopBay(createPayload);
        setSuccessMessage(`Workshop bay "${formData.title}" created successfully.`);
      }

      handleCloseModal();
      await loadBays();
    } catch (err: any) {
      console.error("Save error:", err);
      setErrorMessage(err?.message || "Failed to save workshop card.");
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle Active/Inactive quick toggle
  const handleToggleActive = async (bay: ApiWorkshopBay) => {
    try {
      const nextStatus = !bay.is_active;
      await updateWorkshopBay(bay.id, { is_active: nextStatus });
      setBays((prev) =>
        prev.map((b) => (b.id === bay.id ? { ...b, is_active: nextStatus } : b))
      );
      setSuccessMessage(
        `"${bay.title}" is now ${nextStatus ? "Active (visible on website)" : "Inactive (hidden from website)"}.`
      );
    } catch (err: any) {
      console.error("Status toggle failed:", err);
      setErrorMessage("Failed to update card status.");
    }
  };

  // Delete Prompt
  const handlePromptDelete = (bay: ApiWorkshopBay) => {
    setDeleteModalState({
      isOpen: true,
      bay,
      isDeleting: false,
    });
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deleteModalState.bay) return;
    try {
      setDeleteModalState((prev) => ({ ...prev, isDeleting: true }));
      await deleteWorkshopBay(deleteModalState.bay.id);
      setSuccessMessage(`Workshop bay "${deleteModalState.bay.title}" was deleted.`);
      setDeleteModalState({ isOpen: false, bay: null, isDeleting: false });
      await loadBays();
    } catch (err: any) {
      console.error("Delete failed:", err);
      setErrorMessage("Failed to delete workshop card.");
      setDeleteModalState((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  // Filtered bays
  const filteredBays = bays.filter((bay) => {
    if (statusFilter === "ACTIVE" && !bay.is_active) return false;
    if (statusFilter === "INACTIVE" && bay.is_active) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = bay.title.toLowerCase().includes(q);
      const matchBay = bay.bay_number.toLowerCase().includes(q);
      const matchCat = bay.category?.toLowerCase().includes(q);
      const matchDesc = bay.description.toLowerCase().includes(q);
      const matchLead = bay.lead_technician?.toLowerCase().includes(q);
      const matchEquip = bay.equipment?.toLowerCase().includes(q);
      return matchTitle || matchBay || matchCat || matchDesc || matchLead || matchEquip;
    }
    return true;
  });

  return (
    <AdminGuard>
      <div className="space-y-6">
        {/* Page Title & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                <AdminWrenchIcon className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Workshop Page Management
              </h1>
            </div>
            <p className="text-sm text-slate-500">
              Manage workshop bay cards, station machinery, lead technicians, and display order for the public Workshop page (
              <span className="font-mono text-xs bg-slate-100 text-slate-700 px-1 py-0.5 rounded">
                /workshops
              </span>
              ).
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <AdminPlusIcon className="w-4 h-4" />
            <span>Add Workshop Card</span>
          </button>
        </div>

        {/* Notifications */}
        {errorMessage && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
            <AdminAlertIcon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-rose-700">{errorMessage}</div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 hover:text-rose-600 cursor-pointer"
            >
              <AdminCloseIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {successMessage && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
            <AdminCheckIcon className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-emerald-700">{successMessage}</div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-400 hover:text-emerald-600 cursor-pointer"
            >
              <AdminCloseIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <AdminSearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bays by number, title, description, machinery..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-slate-800 placeholder-slate-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  statusFilter === "ALL"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All ({bays.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("ACTIVE")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  statusFilter === "ACTIVE"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Active ({bays.filter((b) => b.is_active).length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("INACTIVE")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  statusFilter === "INACTIVE"
                    ? "bg-white text-slate-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Inactive ({bays.filter((b) => !b.is_active).length})
              </button>
            </div>
          </div>
        </div>

        {/* Content State */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs animate-pulse h-80"
              />
            ))}
          </div>
        ) : filteredBays.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-md mx-auto shadow-xs">
            <div className="w-12 h-12 bg-slate-100 text-slate-500 rounded-xl flex items-center justify-center mx-auto mb-3">
              <AdminWrenchIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">No Workshop Cards Found</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {searchQuery
                ? `No cards matched "${searchQuery}".`
                : "No workshop cards in database. Click 'Add Workshop Card' to create one."}
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-4 px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Clear Search
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {filteredBays.map((bay) => {
              const displayImage = bay.image_url || "/images/workshop/gallery-1.jpg";
              const machineryLines = (bay.equipment || "")
                .split("\n")
                .map((m) => m.trim())
                .filter(Boolean);

              return (
                <div
                  key={bay.id}
                  className={`bg-white rounded-2xl border transition-all flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
                    bay.is_active ? "border-slate-200" : "border-slate-300 opacity-75 bg-slate-50/50"
                  }`}
                >
                  {/* Card Header with Image */}
                  <div>
                    <div className="relative w-full h-44 bg-slate-100">
                      <Image
                        src={displayImage}
                        alt={bay.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

                      {/* Bay Number Badge */}
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-blue-600 text-white text-[11px] font-bold tracking-wider shadow-xs">
                        {bay.bay_number}
                      </div>

                      {/* Status Badge */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold shadow-xs ${
                            bay.is_active
                              ? "bg-emerald-600 text-white"
                              : "bg-amber-600 text-white"
                          }`}
                        >
                          {bay.is_active ? "Active" : "Inactive"}
                        </span>
                      </div>

                      {/* Category Badge on Image */}
                      {bay.category && (
                        <div className="absolute bottom-3 left-3 text-xs font-semibold text-slate-200">
                          {bay.category}
                        </div>
                      )}
                    </div>

                    {/* Card Body */}
                    <div className="p-5">
                      <h3 className="text-base font-bold text-slate-900 mb-1.5 line-clamp-1" title={bay.title}>
                        {bay.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 mb-3" title={bay.description}>
                        {bay.description}
                      </p>

                      {machineryLines.length > 0 && (
                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs mb-3">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                            Station Machinery ({machineryLines.length}):
                          </span>
                          <ul className="space-y-0.5 text-slate-600 text-[11px]">
                            {machineryLines.slice(0, 3).map((item, idx) => (
                              <li key={idx} className="truncate">
                                &bull; {item}
                              </li>
                            ))}
                            {machineryLines.length > 3 && (
                              <li className="text-blue-600 font-medium text-[10px]">
                                +{machineryLines.length - 3} more items
                              </li>
                            )}
                          </ul>
                        </div>
                      )}

                      {bay.lead_technician && (
                        <div className="text-xs text-slate-500 flex items-center justify-between border-t border-slate-100 pt-2.5">
                          <span className="text-[11px] font-medium text-slate-400">Station Lead:</span>
                          <span className="font-semibold text-slate-700 truncate max-w-[180px]">
                            {bay.lead_technician}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(bay)}
                      className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                        bay.is_active
                          ? "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                          : "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700"
                      }`}
                    >
                      {bay.is_active ? "Deactivate" : "Activate"}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(bay)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                        title="Edit workshop card"
                      >
                        <AdminEditIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePromptDelete(bay)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                        title="Delete workshop card"
                      >
                        <AdminTrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add / Edit Modal */}
        {isModalOpen && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 transition-all"
            role="dialog"
            aria-modal="true"
          >
            <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-8">
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                    <AdminWrenchIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {editingBayId ? "Edit Workshop Bay Card" : "Add Workshop Bay Card"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cards are rendered in the &quot;Explore Our Service Bays&quot; section on /workshops.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSaving || isUploadingImage}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <AdminCloseIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Bay Number / Label */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Bay Label / Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.bay_number}
                      onChange={(e) => setFormData({ ...formData, bay_number: e.target.value })}
                      placeholder="e.g. Bay 01, Diagnostic Bay"
                      className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900 ${
                        formErrors.bay_number ? "border-rose-400" : "border-slate-200"
                      }`}
                    />
                    {formErrors.bay_number && (
                      <p className="text-rose-600 text-xs mt-1">{formErrors.bay_number}</p>
                    )}
                  </div>

                  {/* Category / Badge */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Category / Specialization
                    </label>
                    <input
                      type="text"
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      placeholder="e.g. Electrical Specialty, Brake Systems"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900"
                    />
                  </div>
                </div>

                {/* Card Title */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Card Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Starter & Alternator Testing Lab"
                    className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900 ${
                      formErrors.title ? "border-rose-400" : "border-slate-200"
                    }`}
                  />
                  {formErrors.title && (
                    <p className="text-rose-600 text-xs mt-1">{formErrors.title}</p>
                  )}
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Description <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe the machinery, procedures and capabilities of this bay..."
                    className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900 ${
                      formErrors.description ? "border-rose-400" : "border-slate-200"
                    }`}
                  />
                  {formErrors.description && (
                    <p className="text-rose-600 text-xs mt-1">{formErrors.description}</p>
                  )}
                </div>

                {/* Workshop Card Image */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Workshop Card Image
                    </label>
                    {imagePreview && (
                      <span className="text-[11px] text-emerald-600 font-medium">Image attached</span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {/* Image Preview */}
                    <div className="relative w-32 h-24 rounded-xl bg-slate-200 border border-slate-300 overflow-hidden shrink-0 flex items-center justify-center">
                      {imagePreview ? (
                        <Image
                          src={imagePreview}
                          alt="Card preview"
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center p-2 text-center text-slate-400">
                          <AdminUploadIcon className="w-5 h-5 mb-1" />
                          <span className="text-[10px] font-medium leading-tight">No Image</span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
                        >
                          <AdminUploadIcon className="w-4 h-4 text-slate-600" />
                          <span>{imagePreview ? "Replace Image" : "Upload Image"}</span>
                        </button>
                        {imageFile && (
                          <span className="text-xs text-slate-600 font-medium truncate max-w-[200px]" title={imageFile.name}>
                            {imageFile.name}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Select a photo from your device. Supported formats: JPG, PNG, WebP.
                      </p>
                    </div>
                  </div>
                  {formErrors.image && (
                    <p className="text-rose-600 text-xs">{formErrors.image}</p>
                  )}
                </div>

                {/* Station Machinery (Equipment) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Station Machinery / Equipment Checklist (One per line)
                  </label>
                  <textarea
                    rows={3}
                    value={formData.equipment}
                    onChange={(e) => setFormData({ ...formData, equipment: e.target.value })}
                    placeholder={"300A High-Load Dyno Bench\nPrecision Commutator Lathe\nGrade-H Copper Rewinding Station"}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900 font-mono text-xs"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Each line becomes a bullet point with a checkmark under &quot;Station Machinery&quot; on the card.
                  </p>
                </div>

                {/* Lead Technician */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Station Lead / Technician
                  </label>
                  <input
                    type="text"
                    value={formData.lead_technician}
                    onChange={(e) => setFormData({ ...formData, lead_technician: e.target.value })}
                    placeholder="e.g. Tariq Mahmood (Master Electrician)"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900"
                  />
                </div>

                {/* Active / Inactive Status (Order is automatically newest-first) */}
                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Card Visibility Status
                  </label>
                  <div className="flex items-center gap-3 mt-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.is_active}
                        onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded-md border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-xs sm:text-sm font-semibold text-slate-800">
                        {formData.is_active ? "Active (Visible on Website)" : "Inactive (Hidden)"}
                      </span>
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Cards are automatically ordered with newest created first. Inactive cards remain in Admin but are hidden on /workshops.
                  </p>
                </div>


                {/* Modal Footer Buttons */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={isSaving || isUploadingImage}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isUploadingImage}
                    className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-2"
                  >
                    {isSaving || isUploadingImage ? (
                      <>
                        <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                        <span>{isUploadingImage ? "Uploading Image..." : "Saving..."}</span>
                      </>
                    ) : (
                      <span>{editingBayId ? "Save Changes" : "Create Card"}</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Modal */}
        <AdminDeleteModal
          isOpen={deleteModalState.isOpen}
          title="Delete Workshop Bay Card?"
          message={`Are you sure you want to permanently delete "${deleteModalState.bay?.title || "this bay"}"? This card will no longer appear on the public Workshop page.`}
          itemName={deleteModalState.bay ? `${deleteModalState.bay.bay_number}: ${deleteModalState.bay.title}` : undefined}
          isDeleting={deleteModalState.isDeleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteModalState({ isOpen: false, bay: null, isDeleting: false })}
        />
      </div>
    </AdminGuard>
  );
}

