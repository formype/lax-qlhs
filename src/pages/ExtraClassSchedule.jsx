import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Edit2,
  Trash2,
  Download,
  X,
  ArrowLeft,
  CalendarDays,
  FileEdit,
  LayoutGrid,
  LayoutList,
  Clock,
  MapPin,
  FileText,
  Users
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchExtraClasses,
  fetchAllExtraClassStudents,
  getExtraScheduleMeta,
  updateExtraScheduleMeta,
  listenToExtraClassSchedules,
  addExtraClassSchedule,
  updateExtraClassSchedule,
  deleteExtraClassSchedule
} from '../lib/firebase';
import './ExtraClassSchedule.css';

const DAY_COLUMNS = [
  { key: 'thu2', label: 'Thứ 2' },
  { key: 'thu3', label: 'Thứ 3' },
  { key: 'thu4', label: 'Thứ 4' },
  { key: 'thu5', label: 'Thứ 5' },
  { key: 'thu6', label: 'Thứ 6' }
];

const DEFAULT_SCHEDULE_SLOTS = {
  thu2: '',
  thu3: '',
  thu4: '',
  thu5: '',
  thu6: ''
};

const DEFAULT_FORM = {
  order: 1,
  extraClassId: '',
  subjectName: '',
  studentCount: '',
  schedule: { ...DEFAULT_SCHEDULE_SLOTS },
  location: '',
  note: ''
};

export function ExtraClassSchedule() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isAdmin = Boolean(user && (user.role?.includes('admin') || user.role?.includes('vip-admin')));

  const [meta, setMeta] = useState({
    title: 'THỜI KHÓA BIỂU CÂU LẠC BỘ NGOẠI KHÓA NĂM HỌC: 2026 - 2027',
    effectiveDate: 'Áp dụng từ 05/10/2026'
  });
  const [rows, setRows] = useState([]);
  const [extraClasses, setExtraClasses] = useState([]);
  const [classStudentCounts, setClassStudentCounts] = useState({});
  const [loading, setLoading] = useState(true);

  const [filterDayKey, setFilterDayKey] = useState('');
  const [displayMode, setDisplayMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table'
  );

  // Row create/edit modal (Admin only)
  const [isRowModalOpen, setIsRowModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [formError, setFormError] = useState('');
  const [savingRow, setSavingRow] = useState(false);

  // Header metadata edit modal (Admin only)
  const [isMetaModalOpen, setIsMetaModalOpen] = useState(false);
  const [metaForm, setMetaForm] = useState({ title: '', effectiveDate: '' });
  const [savingMeta, setSavingMeta] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchExtraClasses(),
      fetchAllExtraClassStudents(),
      getExtraScheduleMeta()
    ]).then(([classesData, studentsData, metaData]) => {
      if (!active) return;
      setExtraClasses(classesData);
      const counts = {};
      studentsData.forEach((st) => {
        if (st.extraClassId) {
          counts[st.extraClassId] = (counts[st.extraClassId] || 0) + 1;
        }
      });
      setClassStudentCounts(counts);
      if (metaData) {
        setMeta({
          title: metaData.title || 'THỜI KHÓA BIỂU CÂU LẠC BỘ NGOẠI KHÓA NĂM HỌC: 2026 - 2027',
          effectiveDate: metaData.effectiveDate || 'Áp dụng từ 05/10/2026'
        });
      }
    });

    const unsubscribe = listenToExtraClassSchedules((list) => {
      if (!active) return;
      setRows(list);
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const getResolvedCount = (row) => {
    if (row.studentCount !== null && row.studentCount !== undefined && row.studentCount !== '') {
      return row.studentCount;
    }
    if (row.extraClassId && classStudentCounts[row.extraClassId] !== undefined) {
      return classStudentCounts[row.extraClassId];
    }
    return 0;
  };

  const filteredRows = useMemo(() => {
    if (!filterDayKey) return rows;
    return rows.filter((row) => Boolean((row.schedule?.[filterDayKey] || '').trim()));
  }, [rows, filterDayKey]);

  const openAddModal = () => {
    if (!isAdmin) return;
    const maxOrder = rows.reduce((max, r) => Math.max(max, Number(r.order) || 0), rows.length);
    setEditingRow(null);
    setFormData({
      ...DEFAULT_FORM,
      order: maxOrder + 1,
      schedule: { ...DEFAULT_SCHEDULE_SLOTS }
    });
    setFormError('');
    setIsRowModalOpen(true);
  };

  const openEditModal = (row, fallbackIdx) => {
    if (!isAdmin) return;
    setEditingRow(row);
    setFormData({
      order: Number(row.order) || (fallbackIdx + 1),
      extraClassId: row.extraClassId || '',
      subjectName: row.subjectName || '',
      studentCount:
        row.studentCount !== null && row.studentCount !== undefined ? String(row.studentCount) : '',
      schedule: {
        thu2: row.schedule?.thu2 || '',
        thu3: row.schedule?.thu3 || '',
        thu4: row.schedule?.thu4 || '',
        thu5: row.schedule?.thu5 || '',
        thu6: row.schedule?.thu6 || ''
      },
      location: row.location || '',
      note: row.note || ''
    });
    setFormError('');
    setIsRowModalOpen(true);
  };

  const handleSelectExtraClass = (classId) => {
    const cls = extraClasses.find((c) => c.id === classId);
    setFormData((prev) => ({
      ...prev,
      extraClassId: classId,
      subjectName: cls ? (cls.tenlopngoaikhoa || cls.name || prev.subjectName) : prev.subjectName
    }));
  };

  const handleDayChange = (dayKey, val) => {
    setFormData((prev) => ({
      ...prev,
      schedule: {
        ...prev.schedule,
        [dayKey]: val
      }
    }));
  };

  const handleSaveRow = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFormError('');

    if (!formData.subjectName.trim()) {
      setFormError('Vui lòng nhập hoặc chọn tên Môn học.');
      return;
    }

    setSavingRow(true);
    const payload = {
      ...formData,
      createdBy: user?.fullName || user?.username || 'Admin'
    };

    const res = editingRow
      ? await updateExtraClassSchedule(editingRow.id, payload)
      : await addExtraClassSchedule(payload);

    setSavingRow(false);
    if (res.success) {
      setIsRowModalOpen(false);
      setEditingRow(null);
    } else {
      setFormError(res.error || 'Không thể lưu dòng thời khóa biểu.');
    }
  };

  const handleDeleteRow = async (row) => {
    if (!isAdmin) return;
    if (!window.confirm(`Bạn có chắc chắn muốn xóa "${row.subjectName}" khỏi TKB ngoại khóa?`)) {
      return;
    }
    const res = await deleteExtraClassSchedule(row.id);
    if (!res.success) {
      alert('Không thể xóa: ' + (res.error || ''));
    }
  };

  const openMetaModal = () => {
    if (!isAdmin) return;
    setMetaForm({
      title: meta.title,
      effectiveDate: meta.effectiveDate
    });
    setIsMetaModalOpen(true);
  };

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingMeta(true);
    const res = await updateExtraScheduleMeta(metaForm);
    setSavingMeta(false);
    if (res.success) {
      setMeta({
        title: metaForm.title.trim() || meta.title,
        effectiveDate: metaForm.effectiveDate.trim() || meta.effectiveDate
      });
      setIsMetaModalOpen(false);
    } else {
      alert('Không thể lưu tiêu đề: ' + (res.error || ''));
    }
  };

  const handleExportExcel = async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('TKB Ngoại khóa');

    ws.mergeCells('A1:J1');
    ws.getCell('A1').value = meta.title;
    ws.getCell('A1').font = { name: 'Times New Roman', size: 13, bold: true };
    ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells('A2:J2');
    ws.getCell('A2').value = meta.effectiveDate;
    ws.getCell('A2').font = { name: 'Times New Roman', size: 11, bold: true };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells('A3:A4');
    ws.getCell('A3').value = 'STT';
    ws.mergeCells('B3:B4');
    ws.getCell('B3').value = 'Môn học';
    ws.mergeCells('C3:C4');
    ws.getCell('C3').value = 'Sĩ số';
    ws.mergeCells('D3:H3');
    ws.getCell('D3').value = 'Lịch học';
    ws.getCell('D4').value = 'Thứ 2';
    ws.getCell('E4').value = 'Thứ 3';
    ws.getCell('F4').value = 'Thứ 4';
    ws.getCell('G4').value = 'Thứ 5';
    ws.getCell('H4').value = 'Thứ 6';
    ws.mergeCells('I3:I4');
    ws.getCell('I3').value = 'Địa điểm';
    ws.mergeCells('J3:J4');
    ws.getCell('J3').value = 'Ghi chú';

    const borderStyle = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };

    for (let r = 3; r <= 4; r++) {
      for (let c = 1; c <= 10; c++) {
        const cell = ws.getRow(r).getCell(c);
        cell.font = { name: 'Times New Roman', size: 11, bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = borderStyle;
      }
    }

    filteredRows.forEach((row, idx) => {
      const excelRow = ws.addRow([
        idx + 1,
        row.subjectName || '',
        getResolvedCount(row),
        row.schedule?.thu2 || '',
        row.schedule?.thu3 || '',
        row.schedule?.thu4 || '',
        row.schedule?.thu5 || '',
        row.schedule?.thu6 || '',
        row.location || '',
        row.note || ''
      ]);
      excelRow.eachCell((cell, colNumber) => {
        cell.font = { name: 'Times New Roman', size: 11 };
        cell.border = borderStyle;
        cell.alignment = {
          horizontal: colNumber === 2 || colNumber === 9 || colNumber === 10 ? 'left' : 'center',
          vertical: 'middle'
        };
      });
    });

    ws.columns = [
      { width: 6 },
      { width: 28 },
      { width: 8 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 16 },
      { width: 16 }
    ];

    const buffer = await wb.xlsx.writeBuffer();
    const dateStr = new Date().toISOString().split('T')[0];
    saveAs(new Blob([buffer]), `TKB_CLB_Ngoai_Khoa_${dateStr}.xlsx`);
  };

  return (
    <>
      <Header title="TKB ngoại khóa" />
      <div className="schedule-page">
        <div className="schedule-toolbar">
          <div className="schedule-toolbar-left">
            <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/features')}>
              <ArrowLeft size={15} /> Tính năng
            </Button>
            <div className="schedule-view-toggle">
              <button
                type="button"
                className={`schedule-view-btn ${displayMode === 'cards' ? 'active' : ''}`}
                onClick={() => setDisplayMode('cards')}
              >
                <LayoutList size={15} /> Thẻ gọn
              </button>
              <button
                type="button"
                className={`schedule-view-btn ${displayMode === 'table' ? 'active' : ''}`}
                onClick={() => setDisplayMode('table')}
              >
                <LayoutGrid size={15} /> Bảng đầy đủ
              </button>
            </div>
          </div>

          <div className="schedule-toolbar-right">
            {filteredRows.length > 0 && (
              <Button type="button" variant="secondary" size="sm" onClick={handleExportExcel}>
                <Download size={15} /> Xuất Excel
              </Button>
            )}
            {isAdmin && (
              <>
                <Button type="button" variant="secondary" size="sm" onClick={openMetaModal}>
                  <FileEdit size={15} /> Sửa tiêu đề
                </Button>
                <Button type="button" size="sm" onClick={openAddModal}>
                  <Plus size={16} /> Thêm mới
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="tkb-day-pills" role="tablist" aria-label="Lọc nhanh theo thứ">
          <button
            type="button"
            className={`tkb-day-pill ${filterDayKey === '' ? 'active' : ''}`}
            onClick={() => setFilterDayKey('')}
          >
            Tất cả ({rows.length})
          </button>
          {DAY_COLUMNS.map((d) => {
            const countForDay = rows.filter((r) => Boolean((r.schedule?.[d.key] || '').trim())).length;
            return (
              <button
                key={d.key}
                type="button"
                className={`tkb-day-pill ${filterDayKey === d.key ? 'active' : ''}`}
                onClick={() => setFilterDayKey(d.key)}
              >
                {d.label} ({countForDay})
              </button>
            );
          })}
        </div>

        <div className="tkb-sheet-card">
          <div className="tkb-sheet-header">
            <h2 className="tkb-sheet-title">{meta.title}</h2>
            <p className="tkb-sheet-subtitle">{meta.effectiveDate}</p>
          </div>

          {loading ? (
            <p className="text-sm text-muted" style={{ textAlign: 'center', margin: '18px 0' }}>
              Đang tải thời khóa biểu...
            </p>
          ) : filteredRows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 8px', color: 'var(--text-muted)' }}>
              <CalendarDays size={36} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
              <p style={{ margin: 0, fontWeight: 600 }}>Chưa có dữ liệu thời khóa biểu ngoại khóa</p>
              {isAdmin && (
                <p className="text-xs" style={{ margin: '4px 0 0' }}>
                  Bấm nút &quot;Thêm mới&quot; phía trên để nhập từng môn học vào bảng TKB.
                </p>
              )}
            </div>
          ) : displayMode === 'cards' ? (
            <div className="tkb-mobile-cards">
              {filteredRows.map((row, idx) => {
                const activeSlots = DAY_COLUMNS.filter((d) => Boolean((row.schedule?.[d.key] || '').trim()));
                return (
                  <div key={row.id} className="tkb-mobile-card">
                    <div className="tkb-mc-top">
                      <div className="tkb-mc-title-group">
                        <span className="tkb-mc-stt">{idx + 1}</span>
                        <span className="tkb-mc-subject">{row.subjectName}</span>
                      </div>
                      <div className="tkb-mc-right">
                        <span className="tkb-mc-count">
                          <Users size={12} /> {getResolvedCount(row)} HS
                        </span>
                        {isAdmin && (
                          <div className="tkb-action-group">
                            <button
                              type="button"
                              className="tkb-icon-btn"
                              title="Chỉnh sửa"
                              onClick={() => openEditModal(row, idx)}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              className="tkb-icon-btn danger"
                              title="Xóa"
                              onClick={() => handleDeleteRow(row)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="tkb-mc-slots">
                      {activeSlots.length > 0 ? (
                        activeSlots.map((d) => (
                          <span
                            key={d.key}
                            className={`tkb-mc-slot-badge ${filterDayKey === d.key ? 'highlighted' : ''}`}
                          >
                            <Clock size={13} />
                            {d.label}: {row.schedule[d.key]}
                          </span>
                        ))
                      ) : (
                        <span className="tkb-mc-slot-empty">Chưa xếp giờ học</span>
                      )}
                    </div>

                    {(row.location || row.note) && (
                      <div className="tkb-mc-footer">
                        {row.location && (
                          <span className="tkb-mc-meta">
                            <MapPin size={13} /> {row.location}
                          </span>
                        )}
                        {row.note && (
                          <span className="tkb-mc-meta">
                            <FileText size={13} /> {row.note}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <div className="tkb-scroll-hint">
                ← Vuốt ngang bảng để xem đầy đủ Thứ 2 → Thứ 6, Địa điểm &amp; Ghi chú →
              </div>
              <div className="tkb-table-scroll">
                <table className="tkb-table">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="tkb-col-stt">STT</th>
                      <th rowSpan={2} className="tkb-col-subject">Môn học</th>
                      <th rowSpan={2} className="tkb-col-count">Sĩ số</th>
                      <th colSpan={5}>Lịch học</th>
                      <th rowSpan={2} className="tkb-col-location">Địa điểm</th>
                      <th rowSpan={2} className="tkb-col-note">Ghi chú</th>
                      {isAdmin && (
                        <th rowSpan={2} className="tkb-col-actions">Thao tác</th>
                      )}
                    </tr>
                    <tr>
                      {DAY_COLUMNS.map((d) => (
                        <th key={d.key} className="tkb-col-day">{d.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row, idx) => (
                      <tr key={row.id}>
                        <td className="tkb-col-stt">{idx + 1}</td>
                        <td className="tkb-col-subject">{row.subjectName}</td>
                        <td className="tkb-col-count">{getResolvedCount(row)}</td>
                        {DAY_COLUMNS.map((d) => (
                          <td key={d.key} className="tkb-col-day">
                            {row.schedule?.[d.key] || ''}
                          </td>
                        ))}
                        <td className="tkb-col-location">{row.location || ''}</td>
                        <td className="tkb-col-note">{row.note || ''}</td>
                        {isAdmin && (
                          <td className="tkb-col-actions">
                            <div className="tkb-action-group">
                              <button
                                type="button"
                                className="tkb-icon-btn"
                                title="Chỉnh sửa"
                                onClick={() => openEditModal(row, idx)}
                              >
                                <Edit2 size={15} />
                              </button>
                              <button
                                type="button"
                                className="tkb-icon-btn danger"
                                title="Xóa"
                                onClick={() => handleDeleteRow(row)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {isAdmin && isRowModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="modal-overlay" style={{ zIndex: 99999 }}>
          <div
            className="modal-content"
            style={{
              maxWidth: '500px',
              width: '100%',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden'
            }}
          >
            <div className="modal-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                {editingRow ? 'Chỉnh sửa môn học TKB' : 'Thêm môn học vào TKB'}
              </h3>
              <button
                type="button"
                onClick={() => setIsRowModalOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveRow} className="modal-body flex-col gap-3">
              {extraClasses.length > 0 && (
                <div className="input-group">
                  <label className="input-label">Liên kết lớp ngoại khóa (để tự lấy Sĩ số)</label>
                  <select
                    className="input-field"
                    value={formData.extraClassId}
                    onChange={(e) => handleSelectExtraClass(e.target.value)}
                  >
                    <option value="">-- Không liên kết / Tự nhập --</option>
                    {extraClasses.map((cls) => {
                      const name = cls.tenlopngoaikhoa || cls.name;
                      const cnt = classStudentCounts[cls.id] ?? 0;
                      return (
                        <option key={cls.id} value={cls.id}>
                          {name} ({cnt} HS)
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className="flex-row gap-3">
                <div className="input-group" style={{ width: '90px' }}>
                  <label className="input-label">Thứ tự</label>
                  <input
                    type="number"
                    min={1}
                    className="input-field"
                    value={formData.order}
                    onChange={(e) => setFormData({ ...formData, order: Number(e.target.value) || 1 })}
                  />
                </div>

                <div className="input-group flex-1">
                  <label className="input-label">Môn học *</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="VD: Bóng rổ 1 (Thầy Tú)"
                    value={formData.subjectName}
                    onChange={(e) => setFormData({ ...formData, subjectName: e.target.value })}
                  />
                </div>

                <div className="input-group" style={{ width: '105px' }}>
                  <label className="input-label">Sĩ số</label>
                  <input
                    type="number"
                    min={0}
                    className="input-field"
                    placeholder={
                      formData.extraClassId && classStudentCounts[formData.extraClassId] !== undefined
                        ? `Tự động (${classStudentCounts[formData.extraClassId]})`
                        : '0'
                    }
                    value={formData.studentCount}
                    onChange={(e) => setFormData({ ...formData, studentCount: e.target.value })}
                  />
                </div>
              </div>

              <div className="input-group">
                <label className="input-label">Lịch học (nhập giờ học cho từng thứ)</label>
                <div className="tkb-days-editor">
                  {DAY_COLUMNS.map((d) => (
                    <div key={d.key} className="tkb-day-edit-row">
                      <span className="tkb-day-label">{d.label}</span>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="VD: 16g15-17g00"
                        value={formData.schedule[d.key]}
                        onChange={(e) => handleDayChange(d.key, e.target.value)}
                      />
                      <button
                        type="button"
                        className="tkb-preset-btn"
                        onClick={() => handleDayChange(d.key, formData.schedule[d.key] ? '' : '16g15-17g00')}
                      >
                        {formData.schedule[d.key] ? 'Xóa' : '16g15-17g00'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex-row gap-3">
                <div className="input-group flex-1">
                  <label className="input-label">Địa điểm</label>
                  <input
                    type="text"
                    list="tkb-location-presets"
                    className="input-field"
                    placeholder="VD: Phòng 01, Nhà thi đấu, Sân trường..."
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  />
                  <datalist id="tkb-location-presets">
                    <option value="Phòng 01" />
                    <option value="Nhà thi đấu" />
                    <option value="Sân trường" />
                    <option value="Sân Bóng đá" />
                  </datalist>
                </div>

                <div className="input-group flex-1">
                  <label className="input-label">Ghi chú</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Ghi chú thêm..."
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  />
                </div>
              </div>

              {formError && (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--danger-bg)',
                    color: 'var(--danger)',
                    fontSize: '0.84rem',
                    fontWeight: 500
                  }}
                >
                  {formError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <Button type="button" variant="secondary" fullWidth onClick={() => setIsRowModalOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" fullWidth disabled={savingRow}>
                  {savingRow ? 'Đang lưu...' : editingRow ? 'Lưu thay đổi' : 'Thêm mới'}
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {isAdmin && isMetaModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="modal-overlay" style={{ zIndex: 99999 }}>
          <div
            className="modal-content"
            style={{
              maxWidth: '440px',
              width: '100%',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden'
            }}
          >
            <div className="modal-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                Chỉnh sửa tiêu đề TKB
              </h3>
              <button
                type="button"
                onClick={() => setIsMetaModalOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveMeta} className="modal-body flex-col gap-3">
              <div className="input-group">
                <label className="input-label">Tiêu đề bảng</label>
                <input
                  type="text"
                  className="input-field"
                  value={metaForm.title}
                  onChange={(e) => setMetaForm({ ...metaForm, title: e.target.value })}
                />
              </div>

              <div className="input-group">
                <label className="input-label">Ngày áp dụng</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="VD: Áp dụng từ 05/10/2026"
                  value={metaForm.effectiveDate}
                  onChange={(e) => setMetaForm({ ...metaForm, effectiveDate: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <Button type="button" variant="secondary" fullWidth onClick={() => setIsMetaModalOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" fullWidth disabled={savingMeta}>
                  {savingMeta ? 'Đang lưu...' : 'Lưu tiêu đề'}
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
