import React, { useState, useEffect, useMemo } from 'react';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import {
  fetchLinkedSubjects,
  addLinkedSubject,
  updateLinkedSubject,
  deleteLinkedSubject
} from '../lib/firebase';
import { Plus, Trash2, Edit2, BookOpen, Search, CheckCircle, AlertCircle, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { format } from 'date-fns';
import './ManageExtraClasses.css';

const ITEMS_PER_PAGE = 10;

const normalizeSubjectName = (value) =>
  (value || '').normalize('NFC').replace(/\s+/g, ' ').trim();

const findDuplicateSubject = (subjects, rawName, excludeId = null) => {
  const clean = normalizeSubjectName(rawName).toLowerCase();
  if (!clean) return null;
  return (
    subjects.find(
      (s) => s.id !== excludeId && normalizeSubjectName(s.tenmonhoc || s.name).toLowerCase() === clean
    ) || null
  );
};

// Parse `<Khối>-<Tên lớp>-<Thứ tự lớp>` (e.g. `6-STEM-1` -> grade: '6', classGroupName: 'STEM')
const parseLinkedClassParts = (rawName) => {
  const clean = normalizeSubjectName(rawName);
  if (!clean) return { grade: '', classGroupName: '' };

  const parts = clean.split('-').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) {
    return {
      grade: parts[0],
      classGroupName: parts.slice(1, parts.length - 1).join('-')
    };
  }
  if (parts.length === 2) {
    return {
      grade: parts[0],
      classGroupName: parts[1]
    };
  }
  return {
    grade: '',
    classGroupName: clean
  };
};

export function ManageLinkedSubjects() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [filterClassGroup, setFilterClassGroup] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modal edit state
  const [editingSubject, setEditingSubject] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editSubjectName, setEditSubjectName] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const isAdmin = user?.role?.includes('admin') || user?.role?.includes('vip-admin');

  const loadData = async () => {
    setLoading(true);
    const data = await fetchLinkedSubjects();
    setSubjects(data);
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) {
      loadData();
    }
  }, [isAdmin]);

  const duplicateOnAdd = useMemo(
    () => findDuplicateSubject(subjects, newSubjectName),
    [newSubjectName, subjects]
  );

  const duplicateOnEdit = useMemo(
    () => (editingSubject ? findDuplicateSubject(subjects, editSubjectName, editingSubject.id) : null),
    [editSubjectName, editingSubject, subjects]
  );

  const handleAdd = async (e) => {
    e.preventDefault();
    const cleanName = normalizeSubjectName(newSubjectName);
    if (!cleanName) {
      setError('Vui lòng nhập tên lớp liên kết.');
      return;
    }
    if (duplicateOnAdd) {
      setError(`Lớp liên kết "${duplicateOnAdd.tenmonhoc || duplicateOnAdd.name}" đã tồn tại. Vui lòng nhập tên khác.`);
      return;
    }
    setError('');
    setSuccess('');
    setSubmitting(true);

    const res = await addLinkedSubject({
      tenmonhoc: cleanName,
      createdBy: user?.fullName || user?.username || 'Admin'
    });

    setSubmitting(false);

    if (res.success) {
      setNewSubjectName('');
      setSuccess('Đã thêm lớp liên kết thành công!');
      loadData();
      setTimeout(() => setSuccess(''), 3500);
    } else {
      setError(res.error || 'Có lỗi xảy ra khi thêm lớp liên kết.');
    }
  };

  const handleDelete = async (subj) => {
    const name = subj.tenmonhoc || subj.name;
    if (window.confirm(`Bạn có chắc chắn muốn xoá lớp liên kết "${name}"?`)) {
      const res = await deleteLinkedSubject(subj.id);
      if (res.success) {
        loadData();
      } else {
        alert(res.error || 'Có lỗi xảy ra khi xoá lớp liên kết.');
      }
    }
  };

  const handleOpenEdit = (subj) => {
    setEditingSubject(subj);
    setEditSubjectName(subj.tenmonhoc || subj.name || '');
    setEditError('');
    setIsEditModalOpen(true);
  };

  const handleCloseEdit = () => {
    setIsEditModalOpen(false);
    setEditingSubject(null);
    setEditError('');
  };

  const handleSaveEdit = async (e) => {
    if (e) e.preventDefault();
    const cleanName = normalizeSubjectName(editSubjectName);
    if (!cleanName) {
      setEditError('Vui lòng nhập tên lớp liên kết.');
      return;
    }
    if (duplicateOnEdit) {
      setEditError(`Tên lớp liên kết "${duplicateOnEdit.tenmonhoc || duplicateOnEdit.name}" đã tồn tại. Không thể đặt trùng tên.`);
      return;
    }
    setEditSaving(true);
    setEditError('');

    const res = await updateLinkedSubject(editingSubject.id, cleanName);
    setEditSaving(false);

    if (res.success) {
      handleCloseEdit();
      loadData();
    } else {
      setEditError(res.error || 'Lỗi khi cập nhật lớp liên kết.');
    }
  };

  const parsedSubjects = useMemo(
    () =>
      subjects.map((s) => {
        const displayName = s.tenmonhoc || s.name || '';
        return {
          ...s,
          _displayName: displayName,
          ...parseLinkedClassParts(displayName)
        };
      }),
    [subjects]
  );

  const gradeOptions = useMemo(() => {
    const map = new Map();
    parsedSubjects.forEach((s) => {
      if (!s.grade) return;
      const key = s.grade.toLowerCase();
      if (!map.has(key)) map.set(key, s.grade);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' })
    );
  }, [parsedSubjects]);

  const classGroupOptions = useMemo(() => {
    const map = new Map();
    parsedSubjects.forEach((s) => {
      if (filterGrade && s.grade.toLowerCase() !== filterGrade.toLowerCase()) return;
      if (!s.classGroupName) return;
      const key = s.classGroupName.toLowerCase();
      if (!map.has(key)) map.set(key, s.classGroupName);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' })
    );
  }, [parsedSubjects, filterGrade]);

  const activeFilterClassGroup = useMemo(() => {
    if (!filterClassGroup) return '';
    const exists = classGroupOptions.some(
      (name) => name.toLowerCase() === filterClassGroup.toLowerCase()
    );
    return exists ? filterClassGroup : '';
  }, [filterClassGroup, classGroupOptions]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = parsedSubjects.filter((s) => {
      if (filterGrade && s.grade.toLowerCase() !== filterGrade.toLowerCase()) {
        return false;
      }
      if (activeFilterClassGroup && s.classGroupName.toLowerCase() !== activeFilterClassGroup.toLowerCase()) {
        return false;
      }
      if (q && !s._displayName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      a._displayName.localeCompare(b._displayName, 'vi', {
        numeric: true,
        sensitivity: 'base'
      })
    );
  }, [parsedSubjects, filterGrade, activeFilterClassGroup, searchQuery]);

  const hasActiveFilter = Boolean(filterGrade || activeFilterClassGroup || searchQuery.trim());

  const totalPages = Math.max(1, Math.ceil(filteredSubjects.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedSubjects = useMemo(() => {
    const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredSubjects.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredSubjects, safePage]);

  const formatTimestamp = (ts) => {
    if (!ts) return '';
    try {
      if (ts.toDate) {
        return format(ts.toDate(), 'dd/MM/yyyy HH:mm');
      }
      if (typeof ts === 'number') {
        return format(new Date(ts), 'dd/MM/yyyy HH:mm');
      }
    } catch {
      return '';
    }
    return '';
  };

  if (!isAdmin) {
    return (
      <>
        <Header title="Thông tin lớp liên kết" />
        <div className="manage-extra-classes-content">
          <div className="p-4 text-center text-danger">
            Bạn không có quyền truy cập vào chức năng này!
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Thông tin lớp liên kết" />
      <div className="manage-extra-classes-content">
        {/* Form thêm lớp liên kết mới */}
        <Card className="mb-3">
          <CardBody>
            <div className="flex-row items-center gap-2 mb-3">
              <div className="extra-class-badge-icon">
                <BookOpen size={18} color="#8b5cf6" />
              </div>
              <h3 className="section-title text-base font-bold m-0" style={{ color: 'var(--text-color)' }}>
                Tạo lớp liên kết mới
              </h3>
            </div>

            <form onSubmit={handleAdd} className="flex-col gap-3">
              {(error || duplicateOnAdd) && (
                <div className="extra-alert error-alert">
                  <AlertCircle size={16} />
                  <span>
                    {error || `Lớp liên kết "${duplicateOnAdd.tenmonhoc || duplicateOnAdd.name}" đã tồn tại (không được trùng tên).`}
                  </span>
                </div>
              )}
              {success && (
                <div className="extra-alert success-alert">
                  <CheckCircle size={16} />
                  <span>{success}</span>
                </div>
              )}

              <div className="input-group full-width">
                <label className="input-label required-label font-semibold">Tên lớp liên kết</label>
                <Input
                  type="text"
                  placeholder="VD: 6-STEM-1, 7-IC3-2..."
                  value={newSubjectName}
                  onChange={(e) => {
                    setNewSubjectName(e.target.value);
                    if (error) setError('');
                  }}
                  required
                />
              </div>

              <Button
                type="submit"
                fullWidth
                disabled={submitting || !newSubjectName.trim() || Boolean(duplicateOnAdd)}
                className="submit-extra-btn"
              >
                <Plus size={18} style={{ marginRight: '6px' }} />
                {submitting ? 'Đang tạo lớp liên kết...' : 'Thêm lớp liên kết'}
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Danh sách lớp liên kết */}
        <Card>
          <CardBody>
            <div className="list-header-row mb-3">
              <div className="flex-row items-center gap-2">
                <h3 className="section-title text-base font-bold m-0" style={{ color: 'var(--text-color)' }}>
                  Danh sách lớp liên kết
                </h3>
                <span className="count-badge">
                  {hasActiveFilter ? `${filteredSubjects.length}/${subjects.length}` : subjects.length}
                </span>
              </div>
              <div className="flex-row items-center gap-2">
                {hasActiveFilter && (
                  <button
                    type="button"
                    className="extra-clear-filter-btn"
                    onClick={() => {
                      setFilterGrade('');
                      setFilterClassGroup('');
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                  >
                    Xóa lọc
                  </button>
                )}
                {totalPages > 1 && (
                  <span className="text-xs text-muted">
                    Trang {safePage}/{totalPages}
                  </span>
                )}
              </div>
            </div>

            {subjects.length > 0 && (
              <div className="linked-filters-row mb-3">
                <div className="linked-filter-item">
                  <label className="linked-filter-label" htmlFor="linked-grade-filter">Khối</label>
                  <select
                    id="linked-grade-filter"
                    className="linked-filter-select"
                    value={filterGrade}
                    onChange={(e) => {
                      setFilterGrade(e.target.value);
                      setCurrentPage(1);
                    }}
                  >
                    <option value="">Tất cả khối</option>
                    {gradeOptions.map((g) => (
                      <option key={g} value={g}>
                        {/^\d+$/.test(g) ? `Khối ${g}` : g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="linked-filter-item">
                  <label className="linked-filter-label" htmlFor="linked-classgroup-filter">Tên lớp</label>
                  <select
                    id="linked-classgroup-filter"
                    className="linked-filter-select"
                    value={activeFilterClassGroup}
                    onChange={(e) => {
                      setFilterClassGroup(e.target.value);
                      setCurrentPage(1);
                    }}
                  >
                    <option value="">Tất cả tên lớp</option>
                    {classGroupOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {subjects.length > 5 && (
              <div className="search-bar-wrapper mb-3">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  className="search-extra-input"
                  placeholder="Tìm kiếm lớp liên kết..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
            )}

            {loading ? (
              <div className="loading-state py-4 text-center text-muted">
                Đang tải danh sách lớp liên kết...
              </div>
            ) : filteredSubjects.length === 0 ? (
              <div className="empty-state py-4 text-center">
                <div className="empty-icon-circle mb-2">
                  <BookOpen size={28} color="#94a3b8" />
                </div>
                <p className="text-muted text-sm m-0">
                  {hasActiveFilter ? 'Không tìm thấy lớp liên kết phù hợp' : 'Chưa có lớp liên kết nào được tạo'}
                </p>
              </div>
            ) : (
              <>
                <div className="extra-classes-grid">
                  {paginatedSubjects.map((s) => {
                    const name = s.tenmonhoc || s.name;
                    const timeStr = formatTimestamp(s.createdAt);
                    return (
                      <div key={s.id} className="extra-class-item-card">
                        <div className="extra-class-info">
                          <div className="extra-class-icon-thumb">
                            <BookOpen size={18} color="#8b5cf6" />
                          </div>
                          <div className="extra-class-details">
                            <h4 className="extra-class-name">{name}</h4>
                            {timeStr && <span className="extra-class-time text-xs text-muted">Tạo lúc: {timeStr}</span>}
                          </div>
                        </div>
                        <div className="extra-class-actions">
                          <button
                            type="button"
                            className="action-btn edit-btn"
                            title="Chỉnh sửa tên lớp liên kết"
                            onClick={() => handleOpenEdit(s)}
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            type="button"
                            className="action-btn delete-btn"
                            title="Xóa lớp liên kết"
                            onClick={() => handleDelete(s)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {totalPages > 1 && (
                  <div className="extra-pagination-bar">
                    <button
                      type="button"
                      className="extra-page-btn"
                      onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                      disabled={safePage <= 1}
                      aria-label="Trang trước"
                    >
                      <ChevronLeft size={16} />
                      <span>Trước</span>
                    </button>

                    <div className="extra-page-numbers">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                        <button
                          key={page}
                          type="button"
                          className={`extra-page-num ${page === safePage ? 'active' : ''}`}
                          onClick={() => setCurrentPage(page)}
                        >
                          {page}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="extra-page-btn"
                      onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                      disabled={safePage >= totalPages}
                      aria-label="Trang sau"
                    >
                      <span>Sau</span>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Modal Chỉnh Sửa */}
      {isEditModalOpen && (
        <div className="modal-overlay" onClick={handleCloseEdit}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: 'min(450px, calc(100vw - 24px))' }}>
            <div className="modal-header flex-row items-center justify-between pb-3 border-b">
              <h3 className="text-base font-bold m-0" style={{ color: 'var(--text-color)' }}>Chỉnh sửa Lớp liên kết</h3>
              <button type="button" className="close-modal-btn" onClick={handleCloseEdit}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="modal-body py-4">
                {(editError || duplicateOnEdit) && (
                  <div className="extra-alert error-alert mb-3">
                    <AlertCircle size={16} />
                    <span>
                      {editError || `Tên lớp liên kết "${duplicateOnEdit.tenmonhoc || duplicateOnEdit.name}" đã tồn tại (không được trùng tên).`}
                    </span>
                  </div>
                )}
                <div className="input-group full-width">
                  <label className="input-label required-label font-semibold">Tên lớp liên kết</label>
                  <Input
                    type="text"
                    value={editSubjectName}
                    onChange={(e) => {
                      setEditSubjectName(e.target.value);
                      if (editError) setEditError('');
                    }}
                    placeholder="Nhập tên mới của lớp liên kết..."
                    autoFocus
                  />
                </div>
              </div>
              <div className="modal-footer flex-row justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="secondary" onClick={handleCloseEdit} disabled={editSaving}>
                  Hủy
                </Button>
                <Button type="submit" disabled={editSaving || !editSubjectName.trim() || Boolean(duplicateOnEdit)}>
                  {editSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
