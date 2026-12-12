import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Edit2,
  LayoutGrid,
  LayoutList,
  MapPin,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
  AlertTriangle,
  Check
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { fetchLinkedSubjects, fetchUsers } from '../lib/firebase';
import {
  IC3_DAY_LIST,
  IC3_PERIOD_KEYS,
  DEFAULT_IC3_TEACHERS,
  DEFAULT_IC3_VIEWER_NAMES,
  normalizePersonName,
  canViewIc3Schedule,
  canEditIc3Schedule,
  listenToIc3Schedules,
  updateIc3AccessConfig,
  seedDefaultIc3SchedulesIfNeeded,
  addIc3TeacherSchedule,
  updateIc3TeacherSchedule,
  deleteIc3TeacherSchedule
} from '../lib/ic3Schedule';
import './Ic3Schedule.css';

const ROOM_PRESETS = ['Phòng Tin học 1', 'Phòng Tin học 3'];

const TEACHER_PRESETS = [
  'Tào Võ Hiền Nhân',
  'Dương Bửu Hòa',
  'Lê Hoàng Sơn',
  'Phạm Thị Quyên',
  'Âu Nhất Tâm'
];

const extractSlotGrade = (slotObj) => {
  const match = String(slotObj?.ic3Class || slotObj?.regularClass || '').match(/(\d+)/);
  return match ? match[1] : '';
};

const getGradeStyleClass = (slotObj) => {
  const g = extractSlotGrade(slotObj);
  if (g === '6') return 'grade-6';
  if (g === '7') return 'grade-7';
  if (g === '8') return 'grade-8';
  return 'grade-other';
};

const formatCompactRoom = (room) => String(room || '').replace(/^Phòng\s+/i, 'P. ');

const getTeacherInitials = (name) => {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const createEmptyDaysMap = () => {
  const days = {};
  IC3_DAY_LIST.forEach(({ key }) => {
    days[key] = { tiet1: null, tiet2: null, tiet3: null, note: '' };
  });
  return days;
};

export function Ic3Schedule() {
  const { user, ic3AccessConfig } = useAuth();
  const navigate = useNavigate();

  const canView = canViewIc3Schedule(user, ic3AccessConfig);
  const canEdit = canEditIc3Schedule(user);
  const isVipAdmin = Boolean(user?.role?.includes('vip-admin'));

  const [teachers, setTeachers] = useState([]);
  const [linkedIc3Classes, setLinkedIc3Classes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [displayMode, setDisplayMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table'
  );
  const [filterTeacherId, setFilterTeacherId] = useState('all');
  const hasAppliedMobileDefaultRef = useRef(false);

  // Cell Slot Editor Modal (canEdit)
  const [cellModal, setCellModal] = useState(null);
  const [cellForm, setCellForm] = useState({
    ic3Class: '',
    regularClass: '',
    room: 'Phòng Tin học 1',
    note: '',
    applyNextPeriod: false
  });
  const [savingCell, setSavingCell] = useState(false);

  // Teacher Create/Edit Modal (canEdit)
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [teacherForm, setTeacherForm] = useState({ teacherName: '', order: 1 });
  const [teacherError, setTeacherError] = useState('');
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Access Control Modal (vip-admin only)
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [accessSearch, setAccessSearch] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);

  useEffect(() => {
    if (!canView) {
      alert('Bạn không có quyền truy cập trang TKB IC3!');
      navigate('/', { replace: true });
      return;
    }

    let active = true;

    const init = async () => {
      if (canEdit) {
        await seedDefaultIc3SchedulesIfNeeded(user?.fullName || user?.username || 'System');
      }
      const subjectsData = await fetchLinkedSubjects();
      if (!active) return;
      const ic3List = (subjectsData || [])
        .map((s) => s.tenmonhoc || s.name || '')
        .filter((name) => name.toUpperCase().includes('IC3'))
        .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }));
      setLinkedIc3Classes(ic3List);
    };

    init();

    const unsubscribe = listenToIc3Schedules((list) => {
      if (!active) return;
      if (list.length === 0 && !canEdit) {
        setTeachers(DEFAULT_IC3_TEACHERS);
      } else {
        setTeachers(list);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [canView, canEdit, navigate, user?.fullName, user?.username]);

  const getTeacherSlotCount = (teacher) => {
    let count = 0;
    IC3_DAY_LIST.forEach(({ key }) => {
      IC3_PERIOD_KEYS.forEach(({ key: pKey }) => {
        const sl = teacher.days?.[key]?.[pKey];
        if (sl && (sl.ic3Class || sl.regularClass)) count += 1;
      });
    });
    return count;
  };

  const myNormName = useMemo(
    () => normalizePersonName(user?.fullName || user?.username || ''),
    [user?.fullName, user?.username]
  );

  const currentUserTeacher = useMemo(() => {
    if (!myNormName) return null;
    return teachers.find((t) => normalizePersonName(t.teacherName) === myNormName) || null;
  }, [teachers, myNormName]);

  useEffect(() => {
    if (typeof window === 'undefined' || teachers.length === 0) return;
    if (!hasAppliedMobileDefaultRef.current && window.innerWidth < 768) {
      setDisplayMode('cards');
      if (currentUserTeacher) {
        setFilterTeacherId(currentUserTeacher.id);
      }
      hasAppliedMobileDefaultRef.current = true;
    }
  }, [teachers, currentUserTeacher]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleMediaChange = (e) => {
      if (e.matches) {
        setDisplayMode('cards');
        if (currentUserTeacher) {
          setFilterTeacherId(currentUserTeacher.id);
        }
      } else {
        setDisplayMode('table');
      }
    };
    mq.addEventListener('change', handleMediaChange);
    return () => mq.removeEventListener('change', handleMediaChange);
  }, [currentUserTeacher]);

  const selectedTeacher = useMemo(() => {
    if (filterTeacherId === 'all') return null;
    return teachers.find((t) => t.id === filterTeacherId) || null;
  }, [teachers, filterTeacherId]);

  const visibleTeachers = useMemo(() => {
    if (!selectedTeacher) return teachers;
    return [selectedTeacher];
  }, [teachers, selectedTeacher]);

  const roomConflicts = useMemo(() => {
    if (!cellModal || !cellForm.room.trim()) return [];
    const { teacher, dayKey, periodKey } = cellModal;
    const normRoom = cellForm.room.trim().toLowerCase();
    const targetPeriods = [periodKey];
    if (cellForm.applyNextPeriod) {
      const idx = IC3_PERIOD_KEYS.findIndex((p) => p.key === periodKey);
      if (idx >= 0 && idx + 1 < IC3_PERIOD_KEYS.length) {
        targetPeriods.push(IC3_PERIOD_KEYS[idx + 1].key);
      }
    }

    const conflicts = [];
    teachers.forEach((other) => {
      if (other.id === teacher.id) return;
      targetPeriods.forEach((pKey) => {
        const sl = other.days?.[dayKey]?.[pKey];
        if (sl && sl.room && sl.room.trim().toLowerCase() === normRoom) {
          const pLabel = IC3_PERIOD_KEYS.find((p) => p.key === pKey)?.label || pKey;
          conflicts.push(
            `${other.teacherName} đang dạy ${sl.ic3Class || sl.regularClass} tại ${sl.room} (${pLabel})`
          );
        }
      });
    });
    return conflicts;
  }, [cellModal, cellForm.room, cellForm.applyNextPeriod, teachers]);

  const openCellEditor = (teacher, dayKey, periodKey, allowTeacherSwitch = false) => {
    if (!canEdit || !teacher) return;
    const dayObj = teacher.days?.[dayKey] || {};
    const existingSlot = dayObj[periodKey] || null;
    setCellModal({ teacher, dayKey, periodKey, allowTeacherSwitch });
    setCellForm({
      ic3Class: existingSlot?.ic3Class || '',
      regularClass: existingSlot?.regularClass || '',
      room: existingSlot?.room || 'Phòng Tin học 1',
      note: dayObj.note || '',
      applyNextPeriod: false
    });
  };

  const openMergedAddEditor = (dayKey, periodKey) => {
    if (!canEdit || teachers.length === 0) return;
    const freeTeacher =
      teachers.find((t) => {
        const sl = t.days?.[dayKey]?.[periodKey];
        return !sl || (!sl.ic3Class && !sl.regularClass && !sl.room);
      }) || teachers[0];
    openCellEditor(freeTeacher, dayKey, periodKey, true);
  };

  const handleSaveCell = async (e) => {
    e.preventDefault();
    if (!cellModal || !canEdit) return;
    const { teacher, dayKey, periodKey } = cellModal;
    const ic3Class = cellForm.ic3Class.trim();
    const regularClass = cellForm.regularClass.trim();
    const room = cellForm.room.trim();
    const nextDays = { ...(teacher.days || createEmptyDaysMap()) };
    const currentDay = { ...(nextDays[dayKey] || { tiet1: null, tiet2: null, tiet3: null, note: '' }) };

    const newSlotVal =
      ic3Class || regularClass || room
        ? { ic3Class, regularClass, room }
        : null;

    currentDay[periodKey] = newSlotVal;
    if (cellForm.applyNextPeriod) {
      const idx = IC3_PERIOD_KEYS.findIndex((p) => p.key === periodKey);
      if (idx >= 0 && idx + 1 < IC3_PERIOD_KEYS.length) {
        currentDay[IC3_PERIOD_KEYS[idx + 1].key] = newSlotVal ? { ...newSlotVal } : null;
      }
    }
    currentDay.note = cellForm.note.trim();
    nextDays[dayKey] = currentDay;

    setSavingCell(true);
    const res = await updateIc3TeacherSchedule(teacher.id, {
      teacherName: teacher.teacherName,
      order: teacher.order,
      days: nextDays,
      updatedBy: user?.fullName || user?.username || 'Admin'
    });
    setSavingCell(false);

    if (res.success) {
      setCellModal(null);
    } else {
      alert(res.error || 'Không thể lưu thay đổi.');
    }
  };

  const handleClearCell = async () => {
    if (!cellModal || !canEdit) return;
    const { teacher, dayKey, periodKey } = cellModal;
    const nextDays = { ...(teacher.days || createEmptyDaysMap()) };
    const currentDay = { ...(nextDays[dayKey] || { tiet1: null, tiet2: null, tiet3: null, note: '' }) };
    currentDay[periodKey] = null;
    currentDay.note = cellForm.note.trim();
    nextDays[dayKey] = currentDay;

    setSavingCell(true);
    const res = await updateIc3TeacherSchedule(teacher.id, {
      teacherName: teacher.teacherName,
      order: teacher.order,
      days: nextDays,
      updatedBy: user?.fullName || user?.username || 'Admin'
    });
    setSavingCell(false);

    if (res.success) {
      setCellModal(null);
    } else {
      alert(res.error || 'Không thể xóa tiết học.');
    }
  };

  const openAddTeacherModal = () => {
    if (!canEdit) return;
    const maxOrder = teachers.reduce((m, t) => Math.max(m, Number(t.order) || 0), 0);
    setEditingTeacher(null);
    setTeacherForm({ teacherName: '', order: maxOrder + 1 });
    setTeacherError('');
    setTeacherModalOpen(true);
  };

  const openEditTeacherModal = (teacher) => {
    if (!canEdit) return;
    setEditingTeacher(teacher);
    setTeacherForm({ teacherName: teacher.teacherName || '', order: Number(teacher.order) || 1 });
    setTeacherError('');
    setTeacherModalOpen(true);
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    const cleanName = teacherForm.teacherName.trim();
    if (!cleanName) {
      setTeacherError('Vui lòng nhập tên giáo viên.');
      return;
    }

    setSavingTeacher(true);
    setTeacherError('');

    const res = editingTeacher
      ? await updateIc3TeacherSchedule(editingTeacher.id, {
          teacherName: cleanName,
          order: teacherForm.order,
          days: editingTeacher.days || createEmptyDaysMap(),
          updatedBy: user?.fullName || user?.username || 'Admin'
        })
      : await addIc3TeacherSchedule({
          teacherName: cleanName,
          order: teacherForm.order,
          days: createEmptyDaysMap(),
          createdBy: user?.fullName || user?.username || 'Admin'
        });

    setSavingTeacher(false);
    if (res.success) {
      setTeacherModalOpen(false);
    } else {
      setTeacherError(res.error || 'Không thể lưu giáo viên.');
    }
  };

  const handleDeleteTeacher = async (teacher) => {
    if (!canEdit) return;
    if (!window.confirm(`Xóa toàn bộ thời khóa biểu IC3 của giáo viên "${teacher.teacherName}"?`)) {
      return;
    }
    const res = await deleteIc3TeacherSchedule(teacher.id);
    if (res.success && filterTeacherId === teacher.id) {
      setFilterTeacherId('all');
    } else if (!res.success) {
      alert(res.error || 'Không thể xóa giáo viên.');
    }
  };

  const openAccessModal = async () => {
    if (!isVipAdmin) return;
    setAccessModalOpen(true);
    setAccessSearch('');
    if (allUsers.length === 0) {
      setLoadingUsers(true);
      const list = await fetchUsers();
      setAllUsers(list || []);
      setLoadingUsers(false);
    }
  };

  const getUserAccessState = (u) => {
    if (u.role?.includes('vip-admin')) {
      return { allowed: true, statusLabel: 'VIP Admin (Mặc định)', locked: true };
    }
    const uid = u.id || '';
    const norm = normalizePersonName(u.fullName || u.username || '');
    const isDefaultName = DEFAULT_IC3_VIEWER_NAMES.some((n) => normalizePersonName(n) === norm);
    const isRevoked =
      (ic3AccessConfig?.revokedUserIds || []).includes(uid) ||
      (ic3AccessConfig?.revokedNames || []).some((n) => normalizePersonName(n) === norm);
    const isExplicitlyAdded =
      (ic3AccessConfig?.allowedUserIds || []).includes(uid) ||
      (ic3AccessConfig?.allowedNames || []).some((n) => normalizePersonName(n) === norm);

    if (isRevoked) {
      return { allowed: false, statusLabel: 'Đã tắt quyền', locked: false, isDefaultName };
    }
    if (isExplicitlyAdded) {
      return { allowed: true, statusLabel: 'Được chỉ định', locked: false, isDefaultName };
    }
    if (isDefaultName) {
      return { allowed: true, statusLabel: 'Mặc định theo tên', locked: false, isDefaultName };
    }
    return { allowed: false, statusLabel: 'Chưa cấp quyền', locked: false, isDefaultName };
  };

  const handleToggleUserAccess = async (targetUser) => {
    if (!isVipAdmin || savingAccess) return;
    const state = getUserAccessState(targetUser);
    if (state.locked) return;

    const uid = targetUser.id;
    const rawName = targetUser.fullName || targetUser.username || '';
    const norm = normalizePersonName(rawName);

    let allowedUserIds = [...(ic3AccessConfig?.allowedUserIds || [])];
    let allowedNames = [...(ic3AccessConfig?.allowedNames || [])];
    let revokedUserIds = [...(ic3AccessConfig?.revokedUserIds || [])];
    let revokedNames = [...(ic3AccessConfig?.revokedNames || [])];

    if (state.allowed) {
      allowedUserIds = allowedUserIds.filter((id) => id !== uid);
      allowedNames = allowedNames.filter((n) => normalizePersonName(n) !== norm);
      if (state.isDefaultName) {
        if (!revokedUserIds.includes(uid)) revokedUserIds.push(uid);
        if (norm && !revokedNames.some((n) => normalizePersonName(n) === norm)) {
          revokedNames.push(rawName);
        }
      }
    } else {
      revokedUserIds = revokedUserIds.filter((id) => id !== uid);
      revokedNames = revokedNames.filter((n) => normalizePersonName(n) !== norm);
      if (!state.isDefaultName && !allowedUserIds.includes(uid)) {
        allowedUserIds.push(uid);
      }
    }

    setSavingAccess(true);
    await updateIc3AccessConfig({
      allowedUserIds,
      allowedNames,
      revokedUserIds,
      revokedNames,
      updatedBy: user?.fullName || user?.username || 'VIP Admin'
    });
    setSavingAccess(false);
  };

  const filteredAccessUsers = useMemo(() => {
    const q = normalizePersonName(accessSearch);
    const checkAllowed = (u) => {
      if (u.role?.includes('vip-admin')) return true;
      const uid = u.id || '';
      const norm = normalizePersonName(u.fullName || u.username || '');
      const isDefaultName = DEFAULT_IC3_VIEWER_NAMES.some((n) => normalizePersonName(n) === norm);
      const isRevoked =
        (ic3AccessConfig?.revokedUserIds || []).includes(uid) ||
        (ic3AccessConfig?.revokedNames || []).some((n) => normalizePersonName(n) === norm);
      if (isRevoked) return false;
      const isExplicitlyAdded =
        (ic3AccessConfig?.allowedUserIds || []).includes(uid) ||
        (ic3AccessConfig?.allowedNames || []).some((n) => normalizePersonName(n) === norm);
      return isExplicitlyAdded || isDefaultName;
    };

    const sorted = [...allUsers].sort((a, b) => {
      const aAllowed = checkAllowed(a) ? 0 : 1;
      const bAllowed = checkAllowed(b) ? 0 : 1;
      if (aAllowed !== bAllowed) return aAllowed - bAllowed;
      return String(a.fullName || a.username || '').localeCompare(
        String(b.fullName || b.username || ''),
        'vi'
      );
    });
    if (!q) return sorted;
    return sorted.filter(
      (u) =>
        normalizePersonName(u.fullName || '').includes(q) ||
        normalizePersonName(u.username || '').includes(q) ||
        normalizePersonName(u.role || '').includes(q)
    );
  }, [allUsers, accessSearch, ic3AccessConfig]);

  if (!canView) return null;

  return (
    <>
      <Header title="TKB IC3" />
      <div className="ic3-schedule-page">
        {/* Compact Top Bar */}
        <div className="ic3-topbar">
          <button type="button" className="ic3-back-btn" onClick={() => navigate('/features')}>
            <ArrowLeft size={16} />
            <span>Tính năng</span>
          </button>

          <div className="ic3-topbar-actions">
            {isVipAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={openAccessModal}
                className="ic3-action-btn access"
              >
                <Shield size={15} />
                <span>Phân quyền</span>
              </Button>
            )}

            {canEdit && (
              <Button size="sm" onClick={openAddTeacherModal} className="ic3-add-teacher-btn">
                <Plus size={15} />
                <span>Thêm giáo viên</span>
              </Button>
            )}
          </div>
        </div>

        {/* Clean Minimal Header + Teacher Filter + View Switch */}
        <div className="ic3-header-strip">
          <h1 className="ic3-main-title">THỜI KHÓA BIỂU IC3</h1>

          <div className="ic3-strip-controls">
            <select
              className="ic3-select-control"
              value={filterTeacherId}
              onChange={(e) => setFilterTeacherId(e.target.value)}
            >
              <option value="all">Tất cả giáo viên ({teachers.length})</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.teacherName} ({getTeacherSlotCount(t)} tiết)
                </option>
              ))}
            </select>

            <div className="ic3-view-toggle">
              <button
                type="button"
                className={`ic3-view-btn ${displayMode === 'table' ? 'active' : ''}`}
                onClick={() => setDisplayMode('table')}
              >
                <LayoutGrid size={15} />
                <span>Bảng</span>
              </button>
              <button
                type="button"
                className={`ic3-view-btn ${displayMode === 'cards' ? 'active' : ''}`}
                onClick={() => setDisplayMode('cards')}
              >
                <LayoutList size={15} />
                <span>Thẻ</span>
              </button>
            </div>
          </div>
        </div>

        {/* Timetable Content */}
        {loading ? (
          <div className="ic3-empty-box">Đang tải thời khóa biểu IC3...</div>
        ) : visibleTeachers.length === 0 ? (
          <div className="ic3-empty-box">Chưa có dữ liệu thời khóa biểu IC3.</div>
        ) : displayMode === 'table' ? (
          <div className="ic3-table-card">
            {selectedTeacher && (
              <div className="ic3-selected-teacher-bar">
                <div className="selected-teacher-info">
                  <span className="selected-teacher-name">{selectedTeacher.teacherName}</span>
                  <span className="selected-teacher-count">
                    {getTeacherSlotCount(selectedTeacher)} tiết / tuần
                  </span>
                </div>
                {canEdit && (
                  <div className="teacher-cell-actions">
                    <button
                      type="button"
                      className="ic3-mini-icon-btn"
                      onClick={() => openEditTeacherModal(selectedTeacher)}
                      title="Sửa giáo viên"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="ic3-mini-icon-btn danger"
                      onClick={() => handleDeleteTeacher(selectedTeacher)}
                      title="Xóa giáo viên"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="ic3-table-scroll">
              <table className="ic3-matrix-table">
                <thead>
                  <tr>
                    <th className="col-day">Thứ</th>
                    {IC3_PERIOD_KEYS.map((p) => (
                      <th key={p.key} className="col-period">
                        {p.label}
                      </th>
                    ))}
                    <th className="col-note">Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedTeacher
                    ? IC3_DAY_LIST.map((day) => {
                        const dayObj = selectedTeacher.days?.[day.key] || {};
                        const isDayActive =
                          IC3_PERIOD_KEYS.some(({ key: pKey }) => {
                            const s = dayObj[pKey];
                            return Boolean(s && (s.ic3Class || s.regularClass || s.room));
                          }) || Boolean(dayObj.note);
                        return (
                          <tr
                            key={`${selectedTeacher.id}_${day.key}`}
                            className={isDayActive ? 'row-active-day' : 'row-empty-day'}
                          >
                            <td className="cell-day">
                              <span className={`day-label-text ${isDayActive ? 'active' : 'quiet'}`}>
                                {day.shortLabel}
                              </span>
                            </td>

                            {IC3_PERIOD_KEYS.map((p) => {
                              const sl = dayObj[p.key] || null;
                              const hasLesson = Boolean(
                                sl && (sl.ic3Class || sl.regularClass || sl.room)
                              );
                              return (
                                <td
                                  key={p.key}
                                  className={`cell-slot ${canEdit ? 'editable' : ''} ${hasLesson ? 'has-lesson' : 'empty-slot'}`}
                                  onClick={() => canEdit && openCellEditor(selectedTeacher, day.key, p.key)}
                                >
                                  {hasLesson ? (
                                    <div className={`ic3-lesson-card ${getGradeStyleClass(sl)}`}>
                                      <div className="lesson-merged-top">
                                        <span className="lesson-ic3-code">{sl.ic3Class || 'IC3'}</span>
                                        {sl.regularClass && (
                                          <span className="lesson-regular-class">{sl.regularClass}</span>
                                        )}
                                      </div>
                                      {sl.room && (
                                        <div className="lesson-room-line">
                                          <MapPin size={10} />
                                          <span>{formatCompactRoom(sl.room)}</span>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="ic3-empty-slot-mark">
                                      {canEdit ? <Plus size={13} className="empty-add-icon" /> : <span>—</span>}
                                    </div>
                                  )}
                                </td>
                              );
                            })}

                            <td
                              className={`cell-note ${canEdit ? 'editable' : ''}`}
                              onClick={() => canEdit && openCellEditor(selectedTeacher, day.key, 'tiet1')}
                            >
                              {dayObj.note ? (
                                <span className="note-text">{dayObj.note}</span>
                              ) : (
                                <span className="note-empty">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    : IC3_DAY_LIST.map((day) => {
                        const dayNotes = teachers
                          .map((t) => {
                            const note = t.days?.[day.key]?.note;
                            return note ? { id: t.id, name: t.teacherName, note } : null;
                          })
                          .filter(Boolean);

                        const isDayActive =
                          IC3_PERIOD_KEYS.some(({ key: pKey }) =>
                            teachers.some((t) => {
                              const s = t.days?.[day.key]?.[pKey];
                              return Boolean(s && (s.ic3Class || s.regularClass || s.room));
                            })
                          ) || dayNotes.length > 0;

                        return (
                          <tr
                            key={day.key}
                            className={isDayActive ? 'row-active-day' : 'row-empty-day'}
                          >
                            <td className="cell-day">
                              <span className={`day-label-text ${isDayActive ? 'active' : 'quiet'}`}>
                                {day.shortLabel}
                              </span>
                            </td>

                            {IC3_PERIOD_KEYS.map((p) => {
                              const mergedEntries = teachers
                                .map((t) => {
                                  const sl = t.days?.[day.key]?.[p.key];
                                  if (!sl || (!sl.ic3Class && !sl.regularClass && !sl.room)) return null;
                                  return { teacher: t, slot: sl };
                                })
                                .filter(Boolean);

                              const hasAny = mergedEntries.length > 0;

                              return (
                                <td
                                  key={p.key}
                                  className={`cell-slot ${!hasAny && canEdit ? 'editable' : ''} ${hasAny ? 'has-lesson' : 'empty-slot'}`}
                                  onClick={() => !hasAny && canEdit && openMergedAddEditor(day.key, p.key)}
                                >
                                  {hasAny ? (
                                    <>
                                      {canEdit && (
                                        <button
                                          type="button"
                                          className="ic3-merged-add-btn"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openMergedAddEditor(day.key, p.key);
                                          }}
                                          title="Thêm giáo viên dạy tiết này"
                                        >
                                          <Plus size={12} />
                                        </button>
                                      )}
                                      <div className="ic3-merged-slot-stack">
                                        {mergedEntries.map(({ teacher, slot: sl }) => (
                                          <div
                                            key={teacher.id}
                                            className={`ic3-lesson-card merged ${getGradeStyleClass(sl)} ${canEdit ? 'editable' : ''}`}
                                            onClick={() => canEdit && openCellEditor(teacher, day.key, p.key)}
                                          >
                                            <div className="lesson-merged-top">
                                              <span className="lesson-ic3-code">{sl.ic3Class || 'IC3'}</span>
                                              {sl.regularClass && (
                                                <span className="lesson-regular-class">{sl.regularClass}</span>
                                              )}
                                            </div>
                                            <div className="lesson-merged-bottom">
                                              <span className="lesson-teacher-tag">{teacher.teacherName}</span>
                                              {sl.room && (
                                                <span className="lesson-room-pill">
                                                  {formatCompactRoom(sl.room)}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </>
                                  ) : (
                                    <div className="ic3-empty-slot-mark">
                                      {canEdit ? <Plus size={13} className="empty-add-icon" /> : <span>—</span>}
                                    </div>
                                  )}
                                </td>
                              );
                            })}

                            <td className="cell-note">
                              {dayNotes.length > 0 ? (
                                <div className="ic3-merged-notes">
                                  {dayNotes.map((item) => (
                                    <div key={item.id} className="note-text">
                                      <strong>{item.name}:</strong> {item.note}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="note-empty">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className={`ic3-cards-view ${visibleTeachers.length === 1 ? 'single-card' : ''}`}>
            {visibleTeachers.map((teacher) => {
              const totalLessons = getTeacherSlotCount(teacher);
              const daysToShow = IC3_DAY_LIST.filter(({ key }) => {
                if (canEdit) return true;
                const d = teacher.days?.[key] || {};
                return (
                  IC3_PERIOD_KEYS.some(({ key: pKey }) => {
                    const s = d[pKey];
                    return Boolean(s && (s.ic3Class || s.regularClass || s.room));
                  }) || Boolean(d.note)
                );
              });

              return (
                <div key={teacher.id} className="ic3-teacher-card">
                  <div className="ic3-teacher-card-header">
                    <div className="teacher-card-identity">
                      <div className="teacher-card-avatar">
                        {getTeacherInitials(teacher.teacherName)}
                      </div>
                      <div>
                        <h3 className="teacher-card-name">{teacher.teacherName}</h3>
                        <span className="teacher-card-meta">{totalLessons} tiết / tuần</span>
                      </div>
                    </div>

                    {canEdit && (
                      <div className="teacher-card-actions">
                        <button
                          type="button"
                          className="ic3-mini-icon-btn"
                          onClick={() => openEditTeacherModal(teacher)}
                          title="Sửa giáo viên"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="ic3-mini-icon-btn danger"
                          onClick={() => handleDeleteTeacher(teacher)}
                          title="Xóa giáo viên"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="ic3-teacher-card-days">
                    {daysToShow.length === 0 ? (
                      <div className="ic3-empty-day-text">Chưa có tiết dạy.</div>
                    ) : (
                      daysToShow.map(({ key, label }) => {
                        const dayObj = teacher.days?.[key] || {};
                        const daySlots = IC3_PERIOD_KEYS.filter(({ key: pKey }) => {
                          const s = dayObj[pKey];
                          return Boolean(s && (s.ic3Class || s.regularClass || s.room));
                        });
                        const hasAnyLesson = daySlots.length > 0;
                        if (!hasAnyLesson && !canEdit) return null;
                        return (
                          <div key={key} className={`ic3-day-block ${!hasAnyLesson ? 'is-empty' : ''}`}>
                            <div className="ic3-day-block-header">
                              <div className="ic3-day-title-wrap">
                                <span className={`ic3-day-dot ${hasAnyLesson ? 'active' : ''}`} />
                                <span className="ic3-day-title">{label}</span>
                              </div>
                              <div className="ic3-day-header-right">
                                {dayObj.note && <span className="ic3-day-note">{dayObj.note}</span>}
                                {hasAnyLesson && (
                                  <span className="ic3-day-slot-count">{daySlots.length} tiết</span>
                                )}
                              </div>
                            </div>

                            <div className="ic3-day-periods-list">
                              {IC3_PERIOD_KEYS.map((p) => {
                                const sl = dayObj[p.key] || null;
                                const hasLesson = Boolean(sl && (sl.ic3Class || sl.regularClass || sl.room));
                                if (!hasLesson && !canEdit) return null;
                                return (
                                  <div
                                    key={p.key}
                                    className={`ic3-mobile-slot ${hasLesson ? getGradeStyleClass(sl) : 'empty'} ${canEdit ? 'editable' : ''}`}
                                    onClick={() => canEdit && openCellEditor(teacher, key, p.key)}
                                  >
                                    <div className="mobile-slot-period-badge">{p.label}</div>
                                    {hasLesson ? (
                                      <div className="mobile-slot-body">
                                        <div className="mobile-slot-top">
                                          <span className="mobile-slot-ic3">{sl.ic3Class || 'IC3'}</span>
                                          {sl.regularClass && (
                                            <span className="mobile-slot-regular">{sl.regularClass}</span>
                                          )}
                                        </div>
                                        {sl.room && (
                                          <div className="mobile-slot-room">
                                            <MapPin size={10} />
                                            <span>{formatCompactRoom(sl.room)}</span>
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="mobile-slot-empty">
                                        <Plus size={12} />
                                        <span>Thêm tiết</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cell Slot Editor Modal */}
      {cellModal && createPortal(
        <div className="modal-overlay" onClick={() => !savingCell && setCellModal(null)}>
          <div className="modal-content ic3-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="ic3-modal-title">Chỉnh sửa tiết dạy IC3</h3>
                <p className="ic3-modal-sub">
                  {cellModal.teacher.teacherName} • {IC3_DAY_LIST.find((d) => d.key === cellModal.dayKey)?.label} • {IC3_PERIOD_KEYS.find((p) => p.key === cellModal.periodKey)?.label}
                </p>
              </div>
              <button type="button" className="close-btn" onClick={() => setCellModal(null)} disabled={savingCell}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCell} className="modal-body">
              {cellModal.allowTeacherSwitch && teachers.length > 0 && (
                <div className="ic3-form-group">
                  <label className="ic3-field-label">Giáo viên giảng dạy</label>
                  <select
                    className="ic3-text-input"
                    value={cellModal.teacher.id}
                    onChange={(e) => {
                      const nextTeacher = teachers.find((t) => t.id === e.target.value);
                      if (nextTeacher) {
                        openCellEditor(nextTeacher, cellModal.dayKey, cellModal.periodKey, true);
                      }
                    }}
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.teacherName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {roomConflicts.length > 0 && (
                <div className="ic3-conflict-alert">
                  <AlertTriangle size={16} />
                  <div>
                    <strong>Cảnh báo trùng phòng học:</strong>
                    {roomConflicts.map((c, i) => (
                      <div key={i}>{c}</div>
                    ))}
                  </div>
                </div>
              )}

              <div className="ic3-form-group">
                <label className="ic3-field-label">Lớp IC3 (VD: 7-IC3-01)</label>
                <input
                  type="text"
                  className="ic3-text-input"
                  value={cellForm.ic3Class}
                  onChange={(e) => setCellForm({ ...cellForm, ic3Class: e.target.value })}
                  placeholder="VD: 7-IC3-01"
                />
                {linkedIc3Classes.length > 0 && (
                  <div className="ic3-quick-chips">
                    {linkedIc3Classes.slice(0, 14).map((name) => (
                      <button
                        key={name}
                        type="button"
                        className={`ic3-quick-chip ${cellForm.ic3Class === name ? 'active' : ''}`}
                        onClick={() => setCellForm({ ...cellForm, ic3Class: name })}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="ic3-form-group">
                <label className="ic3-field-label">Lớp chính khóa (VD: Lớp 7/1 hoặc Lớp 8/2 + 8/5)</label>
                <input
                  type="text"
                  className="ic3-text-input"
                  value={cellForm.regularClass}
                  onChange={(e) => setCellForm({ ...cellForm, regularClass: e.target.value })}
                  placeholder="VD: Lớp 7/1"
                />
              </div>

              <div className="ic3-form-group">
                <label className="ic3-field-label">Phòng học</label>
                <input
                  type="text"
                  className="ic3-text-input"
                  value={cellForm.room}
                  onChange={(e) => setCellForm({ ...cellForm, room: e.target.value })}
                  placeholder="VD: Phòng Tin học 1"
                />
                <div className="ic3-quick-chips">
                  {ROOM_PRESETS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`ic3-quick-chip ${cellForm.room === r ? 'active' : ''}`}
                      onClick={() => setCellForm({ ...cellForm, room: r })}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ic3-form-group">
                <label className="ic3-field-label">Ghi chú của ngày</label>
                <input
                  type="text"
                  className="ic3-text-input"
                  value={cellForm.note}
                  onChange={(e) => setCellForm({ ...cellForm, note: e.target.value })}
                  placeholder="Ghi chú thêm cho ngày này (nếu có)..."
                />
              </div>

              {cellModal.periodKey !== 'tiet3' && (
                <label className="ic3-checkbox-toggle">
                  <input
                    type="checkbox"
                    checked={cellForm.applyNextPeriod}
                    onChange={(e) => setCellForm({ ...cellForm, applyNextPeriod: e.target.checked })}
                  />
                  <span>
                    Áp dụng luôn cho{' '}
                    <strong>{cellModal.periodKey === 'tiet1' ? 'Tiết 2' : 'Tiết 3'}</strong>{' '}
                    cùng ngày
                  </span>
                </label>
              )}

              <div className="ic3-modal-footer-split">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleClearCell}
                  disabled={savingCell}
                  style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                >
                  <Trash2 size={14} />
                  <span>Xóa tiết này</span>
                </Button>
                <div className="ic3-footer-right">
                  <Button type="button" variant="outline" onClick={() => setCellModal(null)} disabled={savingCell}>
                    Hủy
                  </Button>
                  <Button type="submit" disabled={savingCell}>
                    {savingCell ? 'Đang lưu...' : 'Lưu tiết dạy'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Teacher Add/Edit Modal */}
      {teacherModalOpen && createPortal(
        <div className="modal-overlay" onClick={() => !savingTeacher && setTeacherModalOpen(false)}>
          <div className="modal-content ic3-modal-card small" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="ic3-modal-title">
                {editingTeacher ? 'Sửa thông tin giáo viên' : 'Thêm giáo viên dạy IC3'}
              </h3>
              <button type="button" className="close-btn" onClick={() => setTeacherModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveTeacher} className="modal-body">
              {teacherError && <div className="ic3-conflict-alert">{teacherError}</div>}

              <div className="ic3-form-group">
                <label className="ic3-field-label">Họ và tên giáo viên *</label>
                <input
                  type="text"
                  className="ic3-text-input"
                  value={teacherForm.teacherName}
                  onChange={(e) => setTeacherForm({ ...teacherForm, teacherName: e.target.value })}
                  placeholder="Nhập tên giáo viên..."
                  autoFocus
                />
                <div className="ic3-quick-chips">
                  {TEACHER_PRESETS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className={`ic3-quick-chip ${teacherForm.teacherName === name ? 'active' : ''}`}
                      onClick={() => setTeacherForm({ ...teacherForm, teacherName: name })}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ic3-form-group">
                <label className="ic3-field-label">Thứ tự hiển thị</label>
                <input
                  type="number"
                  min="1"
                  className="ic3-text-input"
                  value={teacherForm.order}
                  onChange={(e) => setTeacherForm({ ...teacherForm, order: e.target.value })}
                />
              </div>

              <div className="ic3-footer-right">
                <Button type="button" variant="outline" onClick={() => setTeacherModalOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingTeacher}>
                  {savingTeacher ? 'Đang lưu...' : 'Lưu'}
                </Button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Access Control Modal (VIP Admin ONLY) */}
      {isVipAdmin && accessModalOpen && createPortal(
        <div className="modal-overlay" onClick={() => setAccessModalOpen(false)}>
          <div className="modal-content ic3-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="ic3-modal-title">Phân quyền hiển thị TKB IC3</h3>
                <p className="ic3-modal-sub">
                  Chỉ định thêm hoặc bỏ chỉ định tài khoản được phép xem trang TKB IC3
                </p>
              </div>
              <button type="button" className="close-btn" onClick={() => setAccessModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div className="ic3-access-search-wrap">
                <Search size={16} className="ic3-search-icon" />
                <input
                  type="text"
                  className="ic3-access-search-input"
                  placeholder="Tìm theo họ tên, tên đăng nhập hoặc vai trò..."
                  value={accessSearch}
                  onChange={(e) => setAccessSearch(e.target.value)}
                />
              </div>

              {loadingUsers ? (
                <div className="ic3-empty-box">Đang tải danh sách tài khoản...</div>
              ) : (
                <div className="ic3-access-user-list">
                  {filteredAccessUsers.map((u) => {
                    const state = getUserAccessState(u);
                    return (
                      <div key={u.id} className={`ic3-access-user-row ${state.allowed ? 'allowed' : ''}`}>
                        <div className="ic3-access-user-info">
                          <div className="ic3-access-user-name">
                            {u.fullName || u.username}
                            {u.role && <span className="ic3-role-tag">{Array.isArray(u.role) ? u.role.join(', ') : u.role}</span>}
                          </div>
                          <div className="ic3-access-user-meta">
                            @{u.username} •{' '}
                            <span className={`ic3-access-status ${state.allowed ? 'on' : 'off'}`}>
                              {state.statusLabel}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={state.locked || savingAccess}
                          onClick={() => handleToggleUserAccess(u)}
                          className={`ic3-access-toggle-btn ${state.allowed ? 'on' : 'off'}`}
                        >
                          {state.allowed ? (
                            <>
                              <Check size={14} />
                              <span>{state.locked ? 'Cố định' : 'Đang bật'}</span>
                            </>
                          ) : (
                            <span>Cấp quyền</span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <Button variant="outline" onClick={() => setAccessModalOpen(false)}>
                Đóng
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
