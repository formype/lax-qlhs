import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { 
  fetchExtraClasses, 
  fetchLinkedSubjects,
  fetchStudents, 
  fetchClasses, 
  fetchAllExtraClassStudents,
  fetchAllLinkedClassStudents,
  addStudentsToExtraClass, 
  addStudentsToLinkedClass,
  removeStudentFromExtraClass,
  removeStudentFromLinkedClass,
  removeMultipleStudentsFromExtraClass,
  removeMultipleStudentsFromLinkedClass,
  transferExtraClassStudents,
  transferLinkedClassStudents,
  compareClassNames,
  compareMahs,
  sortExtraClassStudents,
  isStudentDroppedOut,
  extractGradeNumber,
  parseLinkedClassParts
} from '../lib/firebase';
import { 
  Users, 
  FileSpreadsheet, 
  Download, 
  FileUp, 
  Plus, 
  Trash2, 
  Search, 
  CheckCircle, 
  AlertCircle, 
  Sparkles, 
  CheckSquare,
  Square,
  ArrowRight,
  ArrowRightLeft,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  parseWorkbookForEnrollment,
  evaluateEnrollmentPreviewRows,
  stripVNAccents
} from '../lib/extraClassExcel';
import './ManageExtraClassStudents.css';

const MODE_CONFIG = {
  extra: {
    pageTitle: 'Nhập thông tin học sinh ngoại khóa',
    classNoun: 'lớp ngoại khóa',
    classPrefix: 'Lớp ngoại khóa',
    classField: 'tenlopngoaikhoa',
    enrollmentIdField: 'extraClassId',
    enrollmentNameField: 'extraClassName',
    createClassPath: '/extra-classes',
    enforceSingleClass: true,
    enforceLinkedRules: false,
    sortClassesByName: false,
    templateSheetName: 'HocSinhNgoaiKhoa',
    templateFileName: 'Mau_Nhap_Hoc_Sinh_Ngoai_Khoa.xlsx',
    fetchClassesFn: fetchExtraClasses,
    fetchAllEnrolledFn: fetchAllExtraClassStudents,
    addStudentsFn: addStudentsToExtraClass,
    removeSingleFn: removeStudentFromExtraClass,
    removeMultipleFn: removeMultipleStudentsFromExtraClass,
    transferFn: transferExtraClassStudents
  },
  linked: {
    pageTitle: 'Nhập thông tin học sinh lớp liên kết',
    classNoun: 'lớp liên kết',
    classPrefix: 'Lớp liên kết',
    classField: 'tenmonhoc',
    enrollmentIdField: 'linkedClassId',
    enrollmentNameField: 'linkedClassName',
    createClassPath: '/linked-subjects',
    enforceSingleClass: false,
    enforceLinkedRules: true,
    sortClassesByName: true,
    templateSheetName: 'HocSinhLopLienKet',
    templateFileName: 'Mau_Nhap_Hoc_Sinh_Lop_Lien_Ket.xlsx',
    fetchClassesFn: fetchLinkedSubjects,
    fetchAllEnrolledFn: fetchAllLinkedClassStudents,
    addStudentsFn: addStudentsToLinkedClass,
    removeSingleFn: removeStudentFromLinkedClass,
    removeMultipleFn: removeMultipleStudentsFromLinkedClass,
    transferFn: transferLinkedClassStudents
  }
};

const normalizeKhoiLabel = (khoi) => {
  const str = String(khoi || '').trim();
  if (!str) return '';
  return str.startsWith('Khối') ? str : `Khối ${str}`;
};

const extractGradeLabelFromClassName = (rawName) => {
  const match = String(rawName || '').trim().match(/^(\d+)/);
  return match ? `Khối ${match[1]}` : 'all';
};

export function ManageExtraClassStudents({ mode = 'extra' }) {
  const cfg = MODE_CONFIG[mode] || MODE_CONFIG.extra;
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const isAdmin = user?.role?.includes('admin') || user?.role?.includes('vip-admin');

  // Extra/Linked classes list
  const [extraClasses, setExtraClasses] = useState([]);
  const [targetClassGradeFilter, setTargetClassGradeFilter] = useState('all');
  const [targetClassNameFilter, setTargetClassNameFilter] = useState('all');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedClass, setSelectedClass] = useState(null);
  const [loadingClasses, setLoadingClasses] = useState(true);

  // All enrolled students across all extra classes
  const [allEnrolledStudents, setAllEnrolledStudents] = useState([]);
  const [loadingEnrolled, setLoadingEnrolled] = useState(false);
  const [enrolledSearch, setEnrolledSearch] = useState('');
  const [selectedEnrolledIds, setSelectedEnrolledIds] = useState(new Set());
  const [isDeleting, setIsDeleting] = useState(false);

  // Chuyển lớp ngoại khóa state
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [studentsToTransfer, setStudentsToTransfer] = useState([]);
  const [targetTransferClassId, setTargetTransferClassId] = useState('');
  const [transferSaving, setTransferSaving] = useState(false);
  const [transferError, setTransferError] = useState('');

  // Active input mode: 'manual' (Dạng 1) | 'excel' (Dạng 2)
  const [activeTab, setActiveTab] = useState('manual');

  // Dạng 1: Select from all students
  const [allStudents, setAllStudents] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [filterGrade, setFilterGrade] = useState('all');
  const [filterClass, setFilterClass] = useState('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState(new Set()); // Set of student IDs or mahs
  const [addingManual, setAddingManual] = useState(false);
  const [manualSuccess, setManualSuccess] = useState('');
  const [manualError, setManualError] = useState('');

  // Excel import & auto-resolution states
  const [excelFile, setExcelFile] = useState(null);
  const [excelMeta, setExcelMeta] = useState({ isMultiSheet: false, sheetGroups: [] });
  const [rawExcelRows, setRawExcelRows] = useState([]);
  const [excelSheetFilter, setExcelSheetFilter] = useState('all');
  const [excelStatusFilter, setExcelStatusFilter] = useState('all'); // 'all' | 'needs_manual' | 'ready' | 'blocked'
  const [processingExcel, setProcessingExcel] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [savingExcel, setSavingExcel] = useState(false);
  const [excelSuccess, setExcelSuccess] = useState('');
  const [excelError, setExcelError] = useState('');

  // School-wide student picker modal for manual Excel row resolution
  const [pickerTargetRow, setPickerTargetRow] = useState(null);
  const [pickerSearch, setPickerSearch] = useState('');

  // Map of student mahs (uppercase) -> Array of { id, targetClassId, targetClassName }
  const allEnrolledMap = useMemo(() => {
    const map = new Map();
    allEnrolledStudents.forEach(item => {
      const mahs = (item.mahs || '').trim().toUpperCase();
      if (!mahs) return;
      if (!map.has(mahs)) {
        map.set(mahs, []);
      }
      map.get(mahs).push({
        id: item.id,
        targetClassId: item[cfg.enrollmentIdField] || item.extraClassId,
        targetClassName: item[cfg.enrollmentNameField] || item.extraClassName
      });
    });
    return map;
  }, [allEnrolledStudents, cfg.enrollmentIdField, cfg.enrollmentNameField]);

  // Students in currently selected class (sorted by class ascending, then by mahs)
  const enrolledStudents = useMemo(() => {
    if (!selectedClassId) return [];
    const list = allEnrolledStudents.filter(
      s => (s[cfg.enrollmentIdField] || s.extraClassId) === selectedClassId
    );
    return sortExtraClassStudents(list);
  }, [allEnrolledStudents, selectedClassId, cfg.enrollmentIdField]);

  // Helper to check student enrollment status and eligibility rules relative to target class
  const getStudentEnrollmentStatus = (mahs, studentGradeHint = '', targetClassOverride = null, excludeClassId = null) => {
    const clean = (mahs || '').trim().toUpperCase();
    const targetCls = targetClassOverride || selectedClass;
    const targetId = targetCls?.id || '';
    const empty = {
      inCurrent: false,
      inOther: false,
      otherClassName: '',
      blockedByRule: false,
      blockType: '',
      blockLabel: '',
      blockTooltip: ''
    };
    if (!clean) return empty;

    const list = allEnrolledMap.get(clean) || [];
    const inCurrent = excludeClassId ? false : list.some(e => e.targetClassId === targetId);
    const otherList = list.filter(e => e.targetClassId !== (excludeClassId || targetId));
    const inOther = otherList.length > 0;
    const otherClassName = otherList.map(e => e.targetClassName).join(', ');

    let blockedByRule = false;
    let blockType = '';
    let blockLabel = '';
    let blockTooltip = '';

    if (cfg.enforceSingleClass && inOther) {
      blockedByRule = true;
      blockType = 'single_class';
      blockLabel = `Đã học: ${otherClassName}`;
      blockTooltip = `Đã tham gia ${cfg.classNoun} "${otherClassName}"`;
    } else if (cfg.enforceLinkedRules && targetCls) {
      const targetClassName = targetCls[cfg.classField] || targetCls.name || '';
      const targetParts = parseLinkedClassParts(targetClassName);
      const studentGrade = extractGradeNumber(studentGradeHint);

      if (targetParts.grade && studentGrade && studentGrade !== targetParts.grade) {
        blockedByRule = true;
        blockType = 'wrong_grade';
        blockLabel = `Khác khối (${studentGrade})`;
        blockTooltip = `Học sinh khối ${studentGrade} chỉ được tham gia lớp liên kết khối ${targetParts.grade}`;
      } else {
        const gradeConflict = otherList.find(e => {
          const p = parseLinkedClassParts(e.targetClassName);
          return targetParts.grade && p.grade && p.grade !== targetParts.grade;
        });

        if (gradeConflict) {
          const conflictGrade = parseLinkedClassParts(gradeConflict.targetClassName).grade;
          blockedByRule = true;
          blockType = 'wrong_grade';
          blockLabel = `Khác khối (${conflictGrade})`;
          blockTooltip = `Học sinh đã học "${gradeConflict.targetClassName}" (khối ${conflictGrade}), không thể học thêm lớp khối ${targetParts.grade}`;
        } else {
          const nameConflict = otherList.find(e => {
            const p = parseLinkedClassParts(e.targetClassName);
            return (
              targetParts.classGroupName &&
              p.classGroupName &&
              p.classGroupName.toLowerCase() === targetParts.classGroupName.toLowerCase()
            );
          });

          if (nameConflict) {
            blockedByRule = true;
            blockType = 'duplicate_name';
            blockLabel = `Trùng tên: ${nameConflict.targetClassName}`;
            blockTooltip = `Đã học lớp cùng tên "${nameConflict.targetClassName}" (mỗi tên lớp chỉ học 1 lớp)`;
          }
        }
      }
    }

    return {
      inCurrent,
      inOther,
      otherClassName,
      blockedByRule,
      blockType,
      blockLabel,
      blockTooltip
    };
  };

  // Available grade tabs derived from target classes (e.g. `6-IC3-1` -> `Khối 6`)
  const targetClassGradeCounts = useMemo(() => {
    const counts = new Map();
    extraClasses.forEach(c => {
      const label = extractGradeLabelFromClassName(c[cfg.classField] || c.name);
      if (label !== 'all') {
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }))
      .map(([grade, count]) => ({ grade, count }));
  }, [extraClasses, cfg.classField]);

  const classesInTargetGrade = useMemo(() => {
    if (targetClassGradeFilter === 'all') return extraClasses;
    return extraClasses.filter(
      c => extractGradeLabelFromClassName(c[cfg.classField] || c.name) === targetClassGradeFilter
    );
  }, [extraClasses, targetClassGradeFilter, cfg.classField]);

  const targetClassNameCounts = useMemo(() => {
    if (!cfg.enforceLinkedRules) return [];
    const counts = new Map();
    classesInTargetGrade.forEach(c => {
      const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
      if (!classGroupName) return;
      const key = classGroupName.toUpperCase();
      if (!counts.has(key)) {
        counts.set(key, { name: classGroupName, count: 0 });
      }
      counts.get(key).count += 1;
    });
    return Array.from(counts.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' })
    );
  }, [classesInTargetGrade, cfg.enforceLinkedRules, cfg.classField]);

  const filteredTargetClasses = useMemo(() => {
    if (!cfg.enforceLinkedRules || targetClassNameFilter === 'all') {
      return classesInTargetGrade;
    }
    return classesInTargetGrade.filter(c => {
      const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
      return classGroupName.toUpperCase() === targetClassNameFilter.toUpperCase();
    });
  }, [classesInTargetGrade, targetClassNameFilter, cfg.enforceLinkedRules, cfg.classField]);

  // Load classes, regular classes, and all enrollments on mount
  useEffect(() => {
    if (!isAdmin) return;

    const loadInitial = async () => {
      setLoadingClasses(true);
      const [eClassesRaw, cList, enrolledList] = await Promise.all([
        cfg.fetchClassesFn(),
        fetchClasses(),
        cfg.fetchAllEnrolledFn()
      ]);
      const eClasses = cfg.sortClassesByName
        ? [...eClassesRaw].sort((a, b) =>
            (a[cfg.classField] || a.name || '').localeCompare(b[cfg.classField] || b.name || '', 'vi', {
              numeric: true,
              sensitivity: 'base'
            })
          )
        : eClassesRaw;
      setExtraClasses(eClasses);
      setTargetClassGradeFilter('all');
      setTargetClassNameFilter('all');
      setClassesList(cList);
      setAllEnrolledStudents(enrolledList);
      if (eClasses.length > 0) {
        setSelectedClassId(eClasses[0].id);
        setSelectedClass(eClasses[0]);
      } else {
        setSelectedClassId('');
        setSelectedClass(null);
      }
      setLoadingClasses(false);
    };

    loadInitial();
  }, [isAdmin, mode]);

  // Reload all enrollments
  const loadAllEnrolled = async () => {
    setLoadingEnrolled(true);
    const list = await cfg.fetchAllEnrolledFn();
    setAllEnrolledStudents(list);
    setSelectedEnrolledIds(new Set());
    setLoadingEnrolled(false);
  };

  // Load all students for Dạng 1
  const loadAllStudents = async () => {
    if (allStudents.length > 0) return;
    setLoadingStudents(true);
    const data = await fetchStudents();
    setAllStudents(data);
    setLoadingStudents(false);
  };

  // When selected class changes, auto-pick grade from selected class name (e.g. `6-IC3-1` -> `Khối 6`)
  useEffect(() => {
    if (selectedClassId) {
      const cls = extraClasses.find(c => c.id === selectedClassId) || null;
      setSelectedClass(cls);
      setSelectedEnrolledIds(new Set());
      setSelectedToAdd(new Set());
      setManualSuccess('');
      setManualError('');
      setExcelSuccess('');
      setExcelError('');
      // Keep multi-sheet import intact when browsing target classes; clear single-class preview on class switch
      if (!excelMeta.isMultiSheet) {
        setRawExcelRows([]);
        setExcelMeta({ isMultiSheet: false, sheetGroups: [] });
        setExcelFile(null);
      }

      if (cls) {
        const clsTitle = cls[cfg.classField] || cls.name || '';
        const detectedGrade = extractGradeLabelFromClassName(clsTitle);
        setFilterGrade(detectedGrade);
        setFilterClass('all');
      }
    }
  }, [selectedClassId, extraClasses, cfg.classField]);

  // Load all students when opening Dạng 1
  useEffect(() => {
    if (activeTab === 'manual') {
      loadAllStudents();
    }
  }, [activeTab]);

  // Handle Class select change
  const handleClassChange = (e) => {
    setSelectedClassId(e.target.value);
  };

  // Filtered all students for Dạng 1 (sorted by class ascending, then by mahs)
  const filteredAllStudents = allStudents
    .filter(s => {
      if (filterGrade !== 'all') {
        const sKhoi = s.khoi ? (s.khoi.startsWith('Khối') ? s.khoi : `Khối ${s.khoi}`) : '';
        if (sKhoi !== filterGrade) return false;
      }
      if (filterClass !== 'all' && s.tenlop !== filterClass) {
        return false;
      }
      if (studentSearch.trim()) {
        const query = studentSearch.trim().toLowerCase();
        const matchName = (s.hoten || '').toLowerCase().includes(query);
        const matchId = (s.mahs || '').toLowerCase().includes(query);
        if (!matchName && !matchId) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const classComp = compareClassNames(a.tenlop || a.lop || '', b.tenlop || b.lop || '');
      if (classComp !== 0) return classComp;
      return compareMahs(a.mahs, b.mahs);
    });

  // Available students in filtered list (not blocked by enrollment rules)
  const availableStudentsCount = useMemo(() => {
    return filteredAllStudents.filter(s => {
      if (isStudentDroppedOut(s)) return false;
      const status = getStudentEnrollmentStatus(s.mahs, s.khoi || s.tenlop || s.lop);
      return !status.inCurrent && !status.blockedByRule;
    }).length;
  }, [filteredAllStudents, allEnrolledMap, selectedClassId, selectedClass, cfg.enforceSingleClass, cfg.enforceLinkedRules]);

  // Toggle student selection for manual list
  const toggleSelectStudent = (student) => {
    const status = getStudentEnrollmentStatus(student.mahs, student.khoi || student.tenlop || student.lop);
    if (status.inCurrent || status.blockedByRule) return;

    const key = student.id || student.mahs;
    setSelectedToAdd(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  // Toggle select all available in filtered list
  const toggleSelectAllFiltered = () => {
    const availableStudents = filteredAllStudents.filter(s => {
      if (isStudentDroppedOut(s)) return false;
      const status = getStudentEnrollmentStatus(s.mahs, s.khoi || s.tenlop || s.lop);
      return !status.inCurrent && !status.blockedByRule;
    });

    const allSelected = availableStudents.length > 0 && availableStudents.every(s => selectedToAdd.has(s.id || s.mahs));

    if (allSelected) {
      // Deselect all
      setSelectedToAdd(prev => {
        const next = new Set(prev);
        availableStudents.forEach(s => next.delete(s.id || s.mahs));
        return next;
      });
    } else {
      // Select all available
      setSelectedToAdd(prev => {
        const next = new Set(prev);
        availableStudents.forEach(s => next.add(s.id || s.mahs));
        return next;
      });
    }
  };

  // Submit manual selection (Thêm các học sinh đã chọn)
  const handleAddSelectedStudents = async () => {
    if (!selectedClass) {
      setManualError(`Vui lòng chọn ${cfg.classNoun}.`);
      return;
    }
    if (selectedToAdd.size === 0) {
      setManualError('Vui lòng chọn ít nhất một học sinh.');
      return;
    }

    const studentsToAddList = allStudents.filter(s => {
      if (isStudentDroppedOut(s)) return false;
      if (!selectedToAdd.has(s.id || s.mahs)) return false;
      const status = getStudentEnrollmentStatus(s.mahs, s.khoi || s.tenlop || s.lop);
      return !status.inCurrent && !status.blockedByRule;
    });

    if (studentsToAddList.length === 0) {
      setManualError(
        cfg.enforceLinkedRules
          ? 'Không có học sinh hợp lệ để thêm (phải cùng khối và chưa học lớp cùng tên).'
          : `Không có học sinh hợp lệ để thêm (các học sinh đã tham gia ${cfg.classNoun}).`
      );
      return;
    }

    setAddingManual(true);
    setManualError('');
    setManualSuccess('');

    const targetClassName = selectedClass[cfg.classField] || selectedClass.name;

    const res = await cfg.addStudentsFn(
      selectedClass.id,
      targetClassName,
      studentsToAddList,
      user?.fullName || user?.username || 'Admin'
    );

    setAddingManual(false);

    if (res.success) {
      if (res.count === 0 && res.skipped > 0) {
        setManualError(
          cfg.enforceLinkedRules
            ? `Không thể thêm ${res.skipped} học sinh do vi phạm quy tắc cùng khối và khác tên lớp.`
            : `Không thể thêm học sinh do đã tham gia ${cfg.classNoun}.`
        );
      } else {
        const skippedNote = res.skipped > 0 ? ` (bỏ qua ${res.skipped} HS không hợp lệ)` : '';
        setManualSuccess(`✓ Đã thêm thành công ${res.count} học sinh vào lớp "${targetClassName}"!${skippedNote}`);
        setSelectedToAdd(new Set());
        loadAllEnrolled();
        setTimeout(() => setManualSuccess(''), 4000);
      }
    } else {
      setManualError(res.error || 'Có lỗi xảy ra khi thêm học sinh.');
    }
  };

  // Download Sample Excel Template
  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ['Mã học sinh', 'Họ và tên', 'Lớp'],
      ['HS001', 'Nguyễn Văn An', '6/1'],
      ['HS002', 'Trần Thị Bình', '7/2'],
      ['HS003', 'Lê Văn Cường', '8/3']
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 16 }, { wch: 26 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws, cfg.templateSheetName);
    XLSX.writeFile(wb, cfg.templateFileName);
  };

  // Lookups for fast Excel evaluation
  const extraClassesById = useMemo(() => {
    const map = new Map();
    extraClasses.forEach(c => map.set(c.id, c));
    return map;
  }, [extraClasses]);

  const allStudentsByMahs = useMemo(() => {
    const map = new Map();
    allStudents.forEach(s => {
      const clean = (s.mahs || '').trim().toUpperCase();
      if (clean) map.set(clean, s);
    });
    return map;
  }, [allStudents]);

  // Evaluated Excel preview rows (recomputes automatically when user resolves/edits rows or sheets)
  const excelPreview = useMemo(() => {
    if (rawExcelRows.length === 0) return [];
    return evaluateEnrollmentPreviewRows({
      rows: rawExcelRows,
      extraClassesById,
      allStudentsByMahs,
      cfg,
      getStudentEnrollmentStatus
    });
  }, [rawExcelRows, extraClassesById, allEnrolledMap, allStudentsByMahs, cfg, selectedClass]);

  const excelSummary = useMemo(() => {
    let ready = 0;
    let needsManual = 0;
    let inCurrent = 0;
    let blocked = 0;
    let ignored = 0;
    excelPreview.forEach(p => {
      if (p.statusType === 'ready') ready++;
      else if (p.statusType === 'needs_manual' || p.statusType === 'no_target_class') needsManual++;
      else if (p.statusType === 'in_current') inCurrent++;
      else if (p.statusType === 'ignored') ignored++;
      else blocked++;
    });
    return {
      total: excelPreview.length,
      ready,
      needsManual,
      inCurrent,
      blocked,
      ignored
    };
  }, [excelPreview]);

  const filteredExcelPreview = useMemo(() => {
    return excelPreview.filter(item => {
      if (excelMeta.isMultiSheet && excelSheetFilter !== 'all' && item.sheetName !== excelSheetFilter) {
        return false;
      }
      if (excelStatusFilter === 'needs_manual') {
        return item.statusType === 'needs_manual' || item.statusType === 'no_target_class';
      }
      if (excelStatusFilter === 'ready') {
        return item.statusType === 'ready';
      }
      if (excelStatusFilter === 'blocked') {
        return item.statusType === 'blocked' || item.statusType === 'duplicate_in_file' || item.statusType === 'invalid';
      }
      return true;
    });
  }, [excelPreview, excelMeta.isMultiSheet, excelSheetFilter, excelStatusFilter]);

  const pickerFilteredStudents = useMemo(() => {
    if (!pickerTargetRow) return [];
    const query = stripVNAccents(pickerSearch);
    const targetGrade = pickerTargetRow.targetClassName
      ? extractGradeNumber(parseLinkedClassParts(pickerTargetRow.targetClassName).grade)
      : '';
    return allStudents
      .filter(s => {
        if (isStudentDroppedOut(s)) return false;
        if (query) {
          const matchName = stripVNAccents(s.hoten).includes(query);
          const matchId = String(s.mahs || '').toLowerCase().includes(query);
          const matchClass = String(s.tenlop || '').toLowerCase().includes(query);
          return matchName || matchId || matchClass;
        }
        if (targetGrade) {
          return extractGradeNumber(s.khoi || s.tenlop || s.lop) === targetGrade;
        }
        return true;
      })
      .slice(0, 60);
  }, [pickerTargetRow, pickerSearch, allStudents]);

  // Parse Excel File (supports standard 3-col template & multi-sheet non-standard workbooks)
  const processExcel = (file) => {
    setExcelError('');
    setExcelSuccess('');
    setRawExcelRows([]);
    setExcelMeta({ isMultiSheet: false, sheetGroups: [] });
    setExcelSheetFilter('all');
    setExcelStatusFilter('all');
    setProcessingExcel(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        let roster = allStudents;
        if (roster.length === 0) {
          roster = await fetchStudents();
          setAllStudents(roster);
        }

        const result = parseWorkbookForEnrollment({
          arrayBuffer: e.target.result,
          selectedClass,
          extraClasses,
          allStudents: roster,
          classField: cfg.classField
        });

        if (result.error) {
          setExcelError(result.error);
          setProcessingExcel(false);
          return;
        }

        setExcelMeta({
          isMultiSheet: result.isMultiSheet,
          sheetGroups: result.sheetGroups
        });
        setRawExcelRows(result.rows);

        const unresolvedCount = result.rows.filter(r => !r.mahs).length;
        if (unresolvedCount > 0) {
          setExcelStatusFilter('needs_manual');
        }
      } catch (err) {
        console.error('Lỗi đọc file Excel:', err);
        setExcelError('Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng file.');
      } finally {
        setProcessingExcel(false);
      }
    };
    reader.onerror = () => {
      setProcessingExcel(false);
      setExcelError('Không thể đọc file đã chọn.');
    };
    reader.readAsArrayBuffer(file);
  };

  // Manual row resolution actions
  const handleSelectCandidateForRow = (uid, value) => {
    if (value === '__SEARCH_ALL__') {
      const targetRow = excelPreview.find(r => r.uid === uid) || null;
      setPickerTargetRow(targetRow);
      setPickerSearch(targetRow?.excelHoten || '');
      return;
    }

    if (!value) {
      setRawExcelRows(prev =>
        prev.map(r =>
          r.uid === uid
            ? { ...r, mahs: '', hoten: r.excelHoten, tenlop: r.excelTenlop, khoi: '', studentId: null, resolutionStatus: 'unresolved', isIgnored: false }
            : r
        )
      );
      return;
    }

    const picked = allStudentsByMahs.get(value.trim().toUpperCase());
    if (!picked) return;
    setRawExcelRows(prev =>
      prev.map(r =>
        r.uid === uid
          ? {
              ...r,
              mahs: String(picked.mahs || '').trim().toUpperCase(),
              hoten: picked.hoten || r.excelHoten,
              tenlop: picked.tenlop || r.excelTenlop,
              khoi: picked.khoi || '',
              studentId: picked.id || null,
              resolutionStatus: 'manual',
              isIgnored: false
            }
          : r
      )
    );
  };

  const handleToggleIgnoreExcelRow = (uid) => {
    setRawExcelRows(prev =>
      prev.map(r => (r.uid === uid ? { ...r, isIgnored: !r.isIgnored } : r))
    );
  };

  const handleRemapExcelSheet = (sheetName, newTargetClassId) => {
    const targetCls = extraClassesById.get(newTargetClassId) || null;
    const newTargetClassName = targetCls ? targetCls[cfg.classField] || targetCls.name || '' : '';
    setExcelMeta(prev => ({
      ...prev,
      sheetGroups: prev.sheetGroups.map(g =>
        g.sheetName === sheetName
          ? { ...g, targetClassId: newTargetClassId, targetClassName: newTargetClassName }
          : g
      )
    }));
    setRawExcelRows(prev =>
      prev.map(r =>
        r.sheetName === sheetName
          ? { ...r, targetClassId: newTargetClassId, targetClassName: newTargetClassName || sheetName }
          : r
      )
    );
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setExcelFile(file);
      processExcel(file);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setExcelFile(file);
      processExcel(file);
    }
  };

  // Submit Excel Import (supports both single-class and multi-sheet batch import)
  const handleSaveExcelStudents = async () => {
    const readyRows = excelPreview.filter(p => p.statusType === 'ready');
    if (readyRows.length === 0) {
      setExcelError('Không có học sinh hợp lệ nào sẵn sàng để thêm.');
      return;
    }

    if (
      excelSummary.needsManual > 0 &&
      !window.confirm(
        `Hiện còn ${excelSummary.needsManual} dòng chưa xác định được Mã HS (hoặc chưa khớp lớp) và sẽ chưa được thêm.\n\nBạn có muốn tiếp tục thêm ${readyRows.length} học sinh hợp lệ không?`
      )
    ) {
      return;
    }

    // Group ready students by target class ID
    const groupedByClass = new Map();
    readyRows.forEach(item => {
      if (!item.targetClassId) return;
      if (!groupedByClass.has(item.targetClassId)) {
        groupedByClass.set(item.targetClassId, {
          targetClassId: item.targetClassId,
          targetClassName: item.targetClassName,
          students: []
        });
      }
      groupedByClass.get(item.targetClassId).students.push(item);
    });

    if (groupedByClass.size === 0) {
      setExcelError(`Vui lòng chọn ${cfg.classNoun}.`);
      return;
    }

    setSavingExcel(true);
    setExcelError('');
    setExcelSuccess('');

    const creator = user?.fullName || user?.username || 'Admin';
    let totalAdded = 0;
    let totalSkipped = 0;
    let classesUpdated = 0;
    let firstError = '';

    for (const group of groupedByClass.values()) {
      const res = await cfg.addStudentsFn(
        group.targetClassId,
        group.targetClassName,
        group.students,
        creator
      );
      if (res.success) {
        if (res.count > 0) classesUpdated++;
        totalAdded += res.count || 0;
        totalSkipped += res.skipped || 0;
      } else if (!firstError) {
        firstError = res.error || `Lỗi khi lưu vào lớp "${group.targetClassName}".`;
      }
    }

    setSavingExcel(false);

    if (firstError && totalAdded === 0) {
      setExcelError(firstError);
      return;
    }

    if (totalAdded === 0 && totalSkipped > 0) {
      setExcelError(
        cfg.enforceLinkedRules
          ? `Không thể thêm ${totalSkipped} học sinh từ Excel do vi phạm quy tắc cùng khối và khác tên lớp.`
          : 'Không thể thêm học sinh do đã tham gia lớp khác.'
      );
      return;
    }

    const skippedNote = totalSkipped > 0 ? ` (bỏ qua ${totalSkipped} HS không hợp lệ)` : '';
    if (excelMeta.isMultiSheet) {
      setExcelSuccess(
        `✓ Đã thêm thành công ${totalAdded} học sinh vào ${classesUpdated} ${cfg.classNoun}!${skippedNote}`
      );
    } else {
      const targetClassName = selectedClass?.[cfg.classField] || selectedClass?.name || '';
      setExcelSuccess(
        `✓ Đã thêm thành công ${totalAdded} học sinh từ Excel vào lớp "${targetClassName}"!${skippedNote}`
      );
    }

    setRawExcelRows([]);
    setExcelMeta({ isMultiSheet: false, sheetGroups: [] });
    setExcelFile(null);
    loadAllEnrolled();
    setTimeout(() => setExcelSuccess(''), 5000);
  };

  // Xóa 1 học sinh khỏi lớp
  const handleRemoveSingle = async (student) => {
    if (window.confirm(`Bạn có chắc muốn xóa học sinh "${student.hoten}" khỏi ${cfg.classNoun} này?`)) {
      const res = await cfg.removeSingleFn(student.id);
      if (res.success) {
        loadAllEnrolled();
      } else {
        alert(res.error || 'Lỗi khi xóa học sinh.');
      }
    }
  };

  // Xóa nhiều học sinh khỏi lớp
  const handleRemoveMultiple = async () => {
    if (selectedEnrolledIds.size === 0) return;
    if (window.confirm(`Bạn có chắc muốn xóa ${selectedEnrolledIds.size} học sinh đã chọn khỏi ${cfg.classNoun} này?`)) {
      setIsDeleting(true);
      const res = await cfg.removeMultipleFn(Array.from(selectedEnrolledIds));
      setIsDeleting(false);
      if (res.success) {
        setSelectedEnrolledIds(new Set());
        loadAllEnrolled();
      } else {
        alert(res.error || 'Lỗi khi xóa học sinh.');
      }
    }
  };

  // Chuyển 1 học sinh sang lớp ngoại khóa khác
  const handleOpenTransferSingle = (student) => {
    setStudentsToTransfer([student]);
    setTargetTransferClassId('');
    setTransferError('');
    setIsTransferModalOpen(true);
  };

  // Chuyển nhiều học sinh sang lớp ngoại khóa khác
  const handleOpenTransferMultiple = () => {
    if (selectedEnrolledIds.size === 0) return;
    const toMove = enrolledStudents.filter(s => selectedEnrolledIds.has(s.id));
    setStudentsToTransfer(toMove);
    setTargetTransferClassId('');
    setTransferError('');
    setIsTransferModalOpen(true);
  };

  // Đóng modal chuyển lớp
  const handleCloseTransfer = () => {
    if (transferSaving) return;
    setIsTransferModalOpen(false);
    setStudentsToTransfer([]);
    setTargetTransferClassId('');
    setTransferError('');
  };

  // Eligible target classes for transfer modal (same grade & class name for linked mode)
  const availableTransferClasses = useMemo(() => {
    const currentName = selectedClass ? selectedClass[cfg.classField] || selectedClass.name || '' : '';
    const currentParts = cfg.enforceLinkedRules ? parseLinkedClassParts(currentName) : null;

    return extraClasses.filter(c => {
      if (c.id === selectedClassId) return false;
      if (cfg.enforceLinkedRules && currentParts) {
        const candidateParts = parseLinkedClassParts(c[cfg.classField] || c.name || '');
        if (currentParts.grade && candidateParts.grade !== currentParts.grade) {
          return false;
        }
        if (
          currentParts.classGroupName &&
          candidateParts.classGroupName.toLowerCase() !== currentParts.classGroupName.toLowerCase()
        ) {
          return false;
        }
      }
      return true;
    });
  }, [extraClasses, selectedClassId, selectedClass, cfg.classField, cfg.enforceLinkedRules]);

  // Live check whether any selected student already exists in chosen transfer target class
  const transferConflictStudents = useMemo(() => {
    if (!targetTransferClassId || studentsToTransfer.length === 0) return [];
    const targetCls = extraClassesById.get(targetTransferClassId) || null;
    if (!targetCls) return [];

    return studentsToTransfer.filter(st => {
      const cleanMahs = (st.mahs || '').trim().toUpperCase();
      if (!cleanMahs) return false;
      const alreadyInTarget = allEnrolledMap
        .get(cleanMahs)
        ?.some(e => e.targetClassId === targetTransferClassId);
      if (alreadyInTarget) return true;
      if (cfg.enforceLinkedRules) {
        const check = getStudentEnrollmentStatus(
          st.mahs,
          st.khoi || st.tenlop || st.lop,
          targetCls,
          selectedClassId
        );
        return check.blockedByRule;
      }
      return false;
    });
  }, [targetTransferClassId, studentsToTransfer, extraClassesById, allEnrolledMap, cfg.enforceLinkedRules, selectedClassId]);

  const transferConflictMahsSet = useMemo(() => {
    return new Set(
      transferConflictStudents.map(s => (s.mahs || '').trim().toUpperCase())
    );
  }, [transferConflictStudents]);

  // Xác nhận thực hiện chuyển lớp
  const handleConfirmTransfer = async () => {
    if (!targetTransferClassId) {
      setTransferError(`Vui lòng chọn ${cfg.classNoun} chuyển đến.`);
      return;
    }
    const targetCls = extraClasses.find(c => c.id === targetTransferClassId);
    if (!targetCls) {
      setTransferError('Lớp chuyển đến không hợp lệ.');
      return;
    }
    if (studentsToTransfer.length === 0) {
      setTransferError('Không có học sinh nào được chọn để chuyển.');
      return;
    }

    if (transferConflictStudents.length > 0) {
      const targetName = targetCls[cfg.classField] || targetCls.name;
      const first = transferConflictStudents[0];
      setTransferError(
        transferConflictStudents.length === 1
          ? `Học sinh ${first.hoten} (${first.mahs}) đã có trong lớp "${targetName}". Không thể chuyển sang lớp này.`
          : `${transferConflictStudents.length} học sinh đã có trong lớp "${targetName}" (ví dụ: ${first.hoten} - ${first.mahs}). Không thể chuyển lớp.`
      );
      return;
    }

    setTransferSaving(true);
    setTransferError('');
    const targetClassName = targetCls[cfg.classField] || targetCls.name;
    const res = await cfg.transferFn(
      selectedClassId,
      targetTransferClassId,
      targetClassName,
      studentsToTransfer,
      user?.fullName || user?.username || 'Admin'
    );
    setTransferSaving(false);

    if (res.success) {
      setIsTransferModalOpen(false);
      setStudentsToTransfer([]);
      setSelectedEnrolledIds(new Set());
      loadAllEnrolled();
      setManualSuccess(`✓ Đã chuyển thành công ${res.count} học sinh sang lớp "${targetClassName}"!`);
      setTimeout(() => setManualSuccess(''), 4000);
    } else {
      setTransferError(res.error || 'Có lỗi xảy ra khi chuyển lớp.');
    }
  };

  // Toggle chọn học sinh trong danh sách đã tham gia
  const toggleSelectEnrolled = (docId) => {
    setSelectedEnrolledIds(prev => {
      const next = new Set(prev);
      if (next.has(docId)) {
        next.delete(docId);
      } else {
        next.add(docId);
      }
      return next;
    });
  };

  // Filtered enrolled students list (sorted by class ascending, then by mahs)
  const filteredEnrolled = enrolledStudents
    .filter(s => {
      if (!enrolledSearch.trim()) return true;
      const q = enrolledSearch.trim().toLowerCase();
      return (s.hoten || '').toLowerCase().includes(q) || 
             (s.mahs || '').toLowerCase().includes(q) || 
             (s.tenlop || '').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const classComp = compareClassNames(a.tenlop || a.lop || '', b.tenlop || b.lop || '');
      if (classComp !== 0) return classComp;
      return compareMahs(a.mahs, b.mahs);
    });

  // Dynamic grade & regular class options (filtering regular classes by selected grade)
  const gradeOptions = useMemo(() => {
    const set = new Set();
    classesList.forEach(c => {
      const label = normalizeKhoiLabel(c.khoi || extractGradeLabelFromClassName(c.tenlop));
      if (label && label !== 'all') set.add(label);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }));
  }, [classesList]);

  const classOptions = useMemo(() => {
    const matching = classesList.filter(c => {
      if (filterGrade === 'all') return true;
      const cGrade = normalizeKhoiLabel(c.khoi || extractGradeLabelFromClassName(c.tenlop));
      return cGrade === filterGrade;
    });
    return [...matching]
      .sort((a, b) => compareClassNames(a.tenlop || '', b.tenlop || ''))
      .map(c => ({ value: c.tenlop, label: c.tenlop }));
  }, [classesList, filterGrade]);

  const handleGradeFilterChange = (e) => {
    const nextGrade = e.target.value;
    setFilterGrade(nextGrade);
    if (nextGrade !== 'all' && filterClass !== 'all') {
      const selectedRegCls = classesList.find(c => c.tenlop === filterClass);
      const clsGrade = selectedRegCls ? normalizeKhoiLabel(selectedRegCls.khoi || extractGradeLabelFromClassName(selectedRegCls.tenlop)) : '';
      if (clsGrade !== nextGrade) {
        setFilterClass('all');
      }
    }
  };

  const handleRegularClassFilterChange = (e) => {
    const nextClass = e.target.value;
    setFilterClass(nextClass);
    if (nextClass !== 'all') {
      const matchedCls = classesList.find(c => c.tenlop === nextClass);
      const clsGrade = matchedCls
        ? normalizeKhoiLabel(matchedCls.khoi || extractGradeLabelFromClassName(matchedCls.tenlop))
        : extractGradeLabelFromClassName(nextClass);
      if (clsGrade && clsGrade !== 'all') {
        setFilterGrade(clsGrade);
      }
    }
  };

  const handleTargetClassGradeFilter = (nextGrade) => {
    setTargetClassGradeFilter(nextGrade);
    const inGrade = nextGrade === 'all'
      ? extraClasses
      : extraClasses.filter(c => extractGradeLabelFromClassName(c[cfg.classField] || c.name) === nextGrade);

    let matching = inGrade;
    if (cfg.enforceLinkedRules && targetClassNameFilter !== 'all') {
      const byName = inGrade.filter(c => {
        const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
        return classGroupName.toUpperCase() === targetClassNameFilter.toUpperCase();
      });
      if (byName.length > 0) {
        matching = byName;
      } else {
        setTargetClassNameFilter('all');
      }
    }

    if (matching.length > 0 && !matching.some(c => c.id === selectedClassId)) {
      setSelectedClassId(matching[0].id);
    }
  };

  const handleTargetClassNameFilter = (e) => {
    const nextName = e.target.value;
    setTargetClassNameFilter(nextName);
    const matching = nextName === 'all'
      ? classesInTargetGrade
      : classesInTargetGrade.filter(c => {
          const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
          return classGroupName.toUpperCase() === nextName.toUpperCase();
        });
    if (matching.length > 0 && !matching.some(c => c.id === selectedClassId)) {
      setSelectedClassId(matching[0].id);
    }
  };

  const selectedClassGrade = useMemo(() => {
    if (!selectedClass) return 'all';
    return extractGradeLabelFromClassName(selectedClass[cfg.classField] || selectedClass.name);
  }, [selectedClass, cfg.classField]);

  const hideDuplicateGradeFilter = cfg.enforceLinkedRules && selectedClassGrade !== 'all';

  if (!isAdmin) {
    return (
      <>
        <Header title={cfg.pageTitle} />
        <div className="manage-extra-students-content">
          <div className="p-4 text-center text-danger">
            Bạn không có quyền truy cập vào chức năng này!
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title={cfg.pageTitle} />
      <div className="manage-extra-students-content">
        
        {/* Chọn lớp */}
        <Card className="mb-3">
          <CardBody>
            <div className="target-class-header">
              <label className="target-class-title">
                <Sparkles size={17} color="#8b5cf6" />
                <span>Chọn {cfg.classNoun} để nhập học sinh</span>
              </label>
              {selectedClass && (
                <span className="enrolled-badge">
                  Đã có: <strong>{enrolledStudents.length}</strong> học sinh
                </span>
              )}
            </div>

            {loadingClasses ? (
              <div className="py-2 text-muted text-sm">Đang tải danh sách {cfg.classNoun}...</div>
            ) : extraClasses.length === 0 ? (
              <div className="empty-classes-notice p-3 text-center">
                <p className="text-muted text-sm mb-2">Chưa có {cfg.classNoun} nào trong hệ thống.</p>
                <Button 
                  size="sm" 
                  onClick={() => navigate(cfg.createClassPath)}
                  style={{ background: '#8b5cf6', color: '#fff' }}
                >
                  <Plus size={14} style={{ marginRight: '4px' }} />
                  Tạo {cfg.classNoun} trước
                </Button>
              </div>
            ) : (
              <>
                {targetClassGradeCounts.length > 1 && (
                  <div className="target-grade-pills mb-2">
                    <button
                      type="button"
                      className={`target-grade-pill ${targetClassGradeFilter === 'all' ? 'active' : ''}`}
                      onClick={() => handleTargetClassGradeFilter('all')}
                    >
                      <span>Tất cả</span>
                      <span className="pill-count">({extraClasses.length})</span>
                    </button>
                    {targetClassGradeCounts.map(({ grade, count }) => (
                      <button
                        key={grade}
                        type="button"
                        className={`target-grade-pill ${targetClassGradeFilter === grade ? 'active' : ''}`}
                        onClick={() => handleTargetClassGradeFilter(grade)}
                      >
                        <span>{grade}</span>
                        <span className="pill-count">({count})</span>
                      </button>
                    ))}
                  </div>
                )}
                {cfg.enforceLinkedRules && targetClassNameCounts.length > 0 ? (
                  <div className="target-class-controls-grid">
                    <Select
                      label="Tên lớp"
                      value={targetClassNameFilter}
                      onChange={handleTargetClassNameFilter}
                      options={[
                        { value: 'all', label: `Tất cả (${classesInTargetGrade.length})` },
                        ...targetClassNameCounts.map(({ name, count }) => ({
                          value: name.toUpperCase(),
                          label: `${name} (${count})`
                        }))
                      ]}
                    />
                    <Select
                      label={cfg.classPrefix}
                      value={selectedClassId}
                      onChange={handleClassChange}
                      options={filteredTargetClasses.map(c => ({
                        value: c.id,
                        label: c[cfg.classField] || c.name
                      }))}
                    />
                  </div>
                ) : (
                  <div className="target-class-select-wrap">
                    <Select
                      value={selectedClassId}
                      onChange={handleClassChange}
                      options={filteredTargetClasses.map(c => ({
                        value: c.id,
                        label: `${cfg.classPrefix}: ${c[cfg.classField] || c.name}`
                      }))}
                    />
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>

        {selectedClass && (
          <>
            {/* Tabs chọn phương thức nhập */}
            <div className="tabs-header-container mb-3">
              <button
                type="button"
                className={`mode-tab-btn ${activeTab === 'manual' ? 'active' : ''}`}
                onClick={() => setActiveTab('manual')}
              >
                <Users size={18} />
                <span>Chọn từ danh sách</span>
              </button>
              <button
                type="button"
                className={`mode-tab-btn ${activeTab === 'excel' ? 'active' : ''}`}
                onClick={() => setActiveTab('excel')}
              >
                <FileSpreadsheet size={18} />
                <span>Nhập từ Excel</span>
              </button>
            </div>

            {/* DẠNG 1: CHỌN TỪ DANH SÁCH HỌC SINH */}
            {activeTab === 'manual' && (
              <Card className="mb-4">
                <CardBody>
                  <div className="section-header-bar mb-3">
                    <div className="flex-row items-center gap-2">
                      <h3 className="section-title text-base font-bold m-0" style={{ color: 'var(--text-color)' }}>
                        Chọn học sinh thêm vào lớp "{selectedClass[cfg.classField] || selectedClass.name}"
                      </h3>
                      {hideDuplicateGradeFilter && (
                        <span className="grade-sync-pill" title="Tự động đồng bộ theo khối của lớp liên kết">
                          {selectedClassGrade}
                        </span>
                      )}
                    </div>
                    <div className="selected-counter-chip">
                      Đã chọn: <strong>{selectedToAdd.size}</strong> học sinh
                    </div>
                  </div>

                  {manualError && (
                    <div className="extra-alert error-alert mb-3">
                      <AlertCircle size={16} />
                      <span>{manualError}</span>
                    </div>
                  )}
                  {manualSuccess && (
                    <div className="extra-alert success-alert mb-3">
                      <CheckCircle size={16} />
                      <span>{manualSuccess}</span>
                    </div>
                  )}

                  {/* Thanh lọc học sinh */}
                  <div className={`filters-grid mb-3 ${hideDuplicateGradeFilter ? 'filters-grid-2col' : ''}`}>
                    {!hideDuplicateGradeFilter && (
                      <Select
                        label="Khối"
                        value={filterGrade}
                        onChange={handleGradeFilterChange}
                        options={[
                          { value: 'all', label: 'Tất cả các khối' },
                          ...(gradeOptions.length > 0
                            ? gradeOptions
                            : ['Khối 6', 'Khối 7', 'Khối 8', 'Khối 9']
                          ).map(g => ({ value: g, label: g }))
                        ]}
                      />
                    )}
                    <Select
                      label={hideDuplicateGradeFilter ? `Lớp chính khóa (${selectedClassGrade})` : 'Lớp chính khóa'}
                      value={filterClass}
                      onChange={handleRegularClassFilterChange}
                      options={[
                        {
                          value: 'all',
                          label: hideDuplicateGradeFilter ? `Tất cả lớp ${selectedClassGrade}` : 'Tất cả các lớp'
                        },
                        ...classOptions
                      ]}
                    />
                    <div className={`input-group ${hideDuplicateGradeFilter ? '' : 'filter-search-span'}`}>
                      <label className="input-label">Tìm kiếm học sinh</label>
                      <div className="search-bar-wrapper">
                        <Search size={16} className="search-icon" />
                        <input
                          type="text"
                          className="search-extra-input"
                          placeholder="Tìm theo tên hoặc mã HS..."
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Nút Chọn tất cả & Thêm vào lớp */}
                  <div className="action-bar-strip mb-3">
                    <button
                      type="button"
                      className="select-all-btn"
                      onClick={toggleSelectAllFiltered}
                      disabled={availableStudentsCount === 0}
                    >
                      {availableStudentsCount > 0 &&
                       filteredAllStudents.filter(s => {
                         if (isStudentDroppedOut(s)) return false;
                         const status = getStudentEnrollmentStatus(s.mahs, s.khoi || s.tenlop || s.lop);
                         return !status.inCurrent && !status.blockedByRule;
                       }).every(s => selectedToAdd.has(s.id || s.mahs)) ? (
                        <>
                          <CheckSquare size={16} color="#8b5cf6" />
                          <span>Bỏ chọn tất cả</span>
                        </>
                      ) : (
                        <>
                          <Square size={16} />
                          <span>Chọn tất cả ({availableStudentsCount} HS chưa tham gia)</span>
                        </>
                      )}
                    </button>

                    <Button
                      onClick={handleAddSelectedStudents}
                      disabled={addingManual || selectedToAdd.size === 0}
                      className="submit-extra-btn"
                    >
                      <Plus size={16} style={{ marginRight: '6px' }} />
                      {addingManual ? 'Đang thêm...' : `Thêm ${selectedToAdd.size} học sinh vào lớp`}
                    </Button>
                  </div>

                  {/* Danh sách học sinh để check */}
                  {loadingStudents ? (
                    <div className="py-4 text-center text-muted">Đang tải danh sách học sinh...</div>
                  ) : filteredAllStudents.length === 0 ? (
                    <div className="py-4 text-center text-muted text-sm">
                      Không tìm thấy học sinh nào theo bộ lọc hiện tại.
                    </div>
                  ) : (
                    <div className="students-selection-table-wrapper">
                      <table className="extra-students-table">
                        <thead>
                          <tr>
                            <th style={{ width: '48px', textAlign: 'center' }}>Chọn</th>
                            <th style={{ width: '120px' }}>Mã HS</th>
                            <th>Họ và tên</th>
                            <th style={{ width: '90px', textAlign: 'center' }}>Lớp</th>
                            <th style={{ width: '130px', textAlign: 'center' }}>Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAllStudents.map((st) => {
                            const droppedOut = isStudentDroppedOut(st);
                            const {
                              inCurrent,
                              inOther,
                              otherClassName,
                              blockedByRule,
                              blockType,
                              blockLabel,
                              blockTooltip
                            } = getStudentEnrollmentStatus(st.mahs, st.khoi || st.tenlop || st.lop);
                            const isDisabled = droppedOut || inCurrent || blockedByRule;
                            const isChecked = selectedToAdd.has(st.id || st.mahs);
                            return (
                              <tr 
                                key={st.id || st.mahs}
                                className={`student-row ${inCurrent ? 'enrolled-row' : ''} ${blockedByRule ? 'enrolled-other-row' : ''} ${isChecked ? 'selected-row' : ''}`}
                                onClick={() => !isDisabled && toggleSelectStudent(st)}
                                style={droppedOut ? { opacity: 0.55 } : undefined}
                              >
                                <td style={{ textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    checked={inCurrent || isChecked}
                                    disabled={isDisabled}
                                    onChange={() => !isDisabled && toggleSelectStudent(st)}
                                    className="custom-checkbox"
                                  />
                                </td>
                                <td className="font-semibold" style={droppedOut ? { textDecoration: 'line-through' } : undefined}>{st.mahs}</td>
                                <td style={droppedOut ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>{st.hoten}</td>
                                <td style={{ textAlign: 'center' }}>
                                  <span className="class-badge-mini">{st.tenlop}</span>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  {droppedOut ? (
                                    <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626' }}>
                                      Nghỉ bỏ học
                                    </span>
                                  ) : inCurrent ? (
                                    <span className="badge-already-enrolled">Đã trong lớp</span>
                                  ) : isChecked ? (
                                    <span className="badge-selected">Đã chọn</span>
                                  ) : blockedByRule ? (
                                    <span
                                      className={blockType === 'wrong_grade' ? 'badge-error' : 'badge-enrolled-other'}
                                      title={blockTooltip}
                                    >
                                      {blockLabel}
                                    </span>
                                  ) : inOther ? (
                                    <span
                                      className="badge-multi-enrolled"
                                      title={`Đã tham gia: ${otherClassName} (có thể tham gia thêm lớp này)`}
                                    >
                                      Đã học: {otherClassName}
                                    </span>
                                  ) : (
                                    <span className="badge-available">Chưa tham gia</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardBody>
              </Card>
            )}

            {/* NHẬP TỪ FILE EXCEL */}
            {activeTab === 'excel' && (
              <Card className="mb-4">
                <CardBody>
                  <h3 className="section-title text-base font-bold mb-2" style={{ color: 'var(--text-color)' }}>
                    Nhập học sinh từ file Excel
                  </h3>
                  <p className="text-muted text-sm mb-3">
                    Hỗ trợ cả <strong>file mẫu 3 cột</strong> (Mã HS, Họ tên, Lớp) và <strong>file nhiều sheet theo từng {cfg.classNoun}</strong> (tự động nhận diện tên sheet là tên lớp và tra cứu Mã HS theo Họ tên + Lớp).
                  </p>

                  {/* Bước 1: Tải file mẫu */}
                  <div className="excel-step-card mb-3">
                    <div className="step-badge">1</div>
                    <div className="step-content">
                      <h4 className="step-title">Tải file mẫu Excel (.xlsx)</h4>
                      <p className="step-desc">
                        Hoặc tải trực tiếp file danh sách theo khối (tên mỗi sheet là tên {cfg.classNoun}).
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDownloadTemplate}
                      className="download-template-btn"
                    >
                      <Download size={16} style={{ marginRight: '6px' }} />
                      Tải file mẫu Excel
                    </Button>
                  </div>

                  {/* Bước 2: Tải lên file Excel */}
                  <div className="excel-step-card mb-3" style={{ display: 'block' }}>
                    <div className="flex-row items-center gap-2 mb-2">
                      <div className="step-badge">2</div>
                      <h4 className="step-title m-0">Kéo thả hoặc chọn file Excel của bạn</h4>
                    </div>

                    <div
                      className={`excel-dropzone ${dragActive ? 'active' : ''}`}
                      onDragEnter={handleDrag}
                      onDragLeave={handleDrag}
                      onDragOver={handleDrag}
                      onDrop={handleDrop}
                      onClick={() => !processingExcel && fileInputRef.current?.click()}
                    >
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        accept=".xlsx, .xls"
                        style={{ display: 'none' }}
                      />
                      <FileUp size={36} color="#8b5cf6" className="dropzone-icon mb-2" />
                      <h4 className="dropzone-title">
                        {processingExcel
                          ? 'Đang phân tích file Excel và tự động tìm Mã HS...'
                          : 'Nhấn để chọn file hoặc kéo thả vào đây'}
                      </h4>
                      <p className="dropzone-hint text-xs text-muted">Hỗ trợ các định dạng .xlsx, .xls (kể cả file nhiều sheet không có Mã HS)</p>
                      {excelFile && (
                        <div className="selected-filename-chip mt-2">
                          <FileSpreadsheet size={14} />
                          <span>{excelFile.name}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {excelError && (
                    <div className="extra-alert error-alert mb-3">
                      <AlertCircle size={16} />
                      <span>{excelError}</span>
                    </div>
                  )}
                  {excelSuccess && (
                    <div className="extra-alert success-alert mb-3">
                      <CheckCircle size={16} />
                      <span>{excelSuccess}</span>
                    </div>
                  )}

                  {/* Bước 3: Xem trước dữ liệu, chỉnh thủ công các dòng chưa rõ mã và xác nhận */}
                  {excelPreview.length > 0 && (
                    <div className="excel-preview-container mt-4">
                      <div className="section-header-bar mb-3">
                        <div className="flex-row items-center gap-2">
                          <h4 className="font-bold text-sm m-0">Xem trước dữ liệu Excel:</h4>
                          <span className="count-badge">Tổng: {excelSummary.total} HS</span>
                          {excelMeta.isMultiSheet && (
                            <span className="count-badge">{excelMeta.sheetGroups.length} sheet</span>
                          )}
                          <span className="badge-selected">
                            Sẵn sàng: {excelSummary.ready} HS
                          </span>
                          {excelSummary.needsManual > 0 && (
                            <span className="badge-enrolled-other">
                              Cần chỉnh tay: {excelSummary.needsManual} HS
                            </span>
                          )}
                        </div>

                        <Button
                          onClick={handleSaveExcelStudents}
                          disabled={savingExcel || excelSummary.ready === 0}
                          className="submit-extra-btn"
                        >
                          <Plus size={16} style={{ marginRight: '6px' }} />
                          {savingExcel
                            ? 'Đang lưu...'
                            : excelMeta.isMultiSheet
                              ? `Xác nhận thêm ${excelSummary.ready} HS vào các lớp`
                              : `Xác nhận thêm ${excelSummary.ready} HS vào lớp`}
                        </Button>
                      </div>

                      {/* Cảnh báo các dòng cần xử lý thủ công */}
                      {excelSummary.needsManual > 0 && (
                        <div className="extra-alert warning-alert mb-3">
                          <AlertCircle size={16} />
                          <span>
                            Có <strong>{excelSummary.needsManual}</strong> dòng chưa tự khớp được Mã HS (hoặc chưa khớp lớp). Hãy chọn học sinh tương ứng hoặc nhấn <strong>Bỏ qua</strong> ngay trên bảng bên dưới.
                          </span>
                        </div>
                      )}

                      {/* Cảnh báo ánh xạ các sheet chưa khớp tự động */}
                      {excelMeta.isMultiSheet &&
                        excelMeta.sheetGroups.some(g => !g.targetClassId) && (
                          <div className="sheet-mapping-alert mb-3">
                            <div className="font-semibold text-sm mb-2">
                              Một số sheet chưa khớp với {cfg.classNoun} trên hệ thống — vui lòng chọn lớp tương ứng:
                            </div>
                            <div className="sheet-mapping-grid">
                              {excelMeta.sheetGroups
                                .filter(g => !g.targetClassId)
                                .map(g => (
                                  <div key={g.sheetName} className="sheet-mapping-item">
                                    <span className="sheet-tag">Sheet: {g.sheetName} ({g.rowCount} HS)</span>
                                    <select
                                      className="inline-candidate-select"
                                      value={g.targetClassId || ''}
                                      onChange={e => handleRemapExcelSheet(g.sheetName, e.target.value)}
                                    >
                                      <option value="">-- Chọn {cfg.classNoun} --</option>
                                      {extraClasses.map(c => (
                                        <option key={c.id} value={c.id}>
                                          {c[cfg.classField] || c.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                      {/* Thanh lọc trạng thái & lọc sheet */}
                      <div className="excel-filter-toolbar mb-3">
                        <div className="excel-status-pills">
                          <button
                            type="button"
                            className={`excel-filter-pill ${excelStatusFilter === 'all' ? 'active' : ''}`}
                            onClick={() => setExcelStatusFilter('all')}
                          >
                            Tất cả ({excelSummary.total})
                          </button>
                          {excelSummary.needsManual > 0 && (
                            <button
                              type="button"
                              className={`excel-filter-pill warn ${excelStatusFilter === 'needs_manual' ? 'active' : ''}`}
                              onClick={() => setExcelStatusFilter('needs_manual')}
                            >
                              Cần chỉnh thủ công ({excelSummary.needsManual})
                            </button>
                          )}
                          <button
                            type="button"
                            className={`excel-filter-pill ${excelStatusFilter === 'ready' ? 'active' : ''}`}
                            onClick={() => setExcelStatusFilter('ready')}
                          >
                            Sẵn sàng ({excelSummary.ready})
                          </button>
                          {excelSummary.blocked > 0 && (
                            <button
                              type="button"
                              className={`excel-filter-pill ${excelStatusFilter === 'blocked' ? 'active' : ''}`}
                              onClick={() => setExcelStatusFilter('blocked')}
                            >
                              Vi phạm/Trùng ({excelSummary.blocked})
                            </button>
                          )}
                        </div>

                        {excelMeta.isMultiSheet && (
                          <select
                            className="inline-sheet-filter-select"
                            value={excelSheetFilter}
                            onChange={e => setExcelSheetFilter(e.target.value)}
                          >
                            <option value="all">
                              Tất cả sheet ({excelMeta.sheetGroups.length})
                            </option>
                            {excelMeta.sheetGroups.map(g => (
                              <option key={g.sheetName} value={g.sheetName}>
                                Sheet {g.sheetName} ({g.rowCount} HS)
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="students-selection-table-wrapper" style={{ maxHeight: '420px' }}>
                        <table className="extra-students-table">
                          <thead>
                            <tr>
                              <th style={{ width: '48px', textAlign: 'center' }}>STT</th>
                              {excelMeta.isMultiSheet && <th style={{ width: '105px' }}>Lớp LK</th>}
                              <th style={{ width: '110px' }}>Mã HS</th>
                              <th>Họ và tên</th>
                              <th style={{ width: '78px', textAlign: 'center' }}>Lớp</th>
                              <th style={{ minWidth: '185px', textAlign: 'center' }}>Trạng thái / Điều chỉnh</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredExcelPreview.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={excelMeta.isMultiSheet ? 6 : 5}
                                  style={{ textAlign: 'center', padding: '18px' }}
                                  className="text-muted text-sm"
                                >
                                  Không có dòng nào phù hợp với bộ lọc đang chọn.
                                </td>
                              </tr>
                            ) : (
                              filteredExcelPreview.map((item, idx) => {
                                const needsEdit = item.statusType === 'needs_manual';
                                return (
                                  <tr
                                    key={item.uid}
                                    className={
                                      item.inCurrent
                                        ? 'enrolled-row'
                                        : item.blockedByRule
                                          ? 'enrolled-other-row'
                                          : needsEdit || item.statusType === 'invalid'
                                            ? 'error-row'
                                            : ''
                                    }
                                  >
                                    <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                                    {excelMeta.isMultiSheet && (
                                      <td>
                                        <span className="class-badge-mini">
                                          {item.targetClassName || item.sheetName}
                                        </span>
                                      </td>
                                    )}
                                    <td className="font-semibold">
                                      {item.mahs ? (
                                        <div className="excel-mahs-cell">
                                          <span>{item.mahs}</span>
                                          {!item.hasMahsColumn && !item.isIgnored && (
                                            <button
                                              type="button"
                                              className="inline-edit-student-btn"
                                              title="Chọn lại học sinh khác"
                                              onClick={() => {
                                                setPickerTargetRow(item);
                                                setPickerSearch(item.excelHoten || '');
                                              }}
                                            >
                                              Đổi
                                            </button>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-danger text-xs">Chưa có</span>
                                      )}
                                    </td>
                                    <td>
                                      <div>{item.hoten || item.excelHoten || '---'}</div>
                                      {item.resolutionStatus === 'auto_fuzzy' &&
                                        item.excelHoten &&
                                        item.excelHoten !== item.hoten && (
                                          <div className="excel-fuzzy-hint">
                                            File: "{item.excelHoten}"
                                          </div>
                                        )}
                                    </td>
                                    <td style={{ textAlign: 'center' }}>
                                      {item.tenlop ? (
                                        <span className="class-badge-mini">{item.tenlop}</span>
                                      ) : (
                                        '---'
                                      )}
                                    </td>
                                    <td style={{ textAlign: 'center' }}>
                                      {item.isIgnored ? (
                                        <div className="manual-resolve-actions">
                                          <span className="badge-available">Đã bỏ qua</span>
                                          <button
                                            type="button"
                                            className="inline-mini-btn"
                                            onClick={() => handleToggleIgnoreExcelRow(item.uid)}
                                          >
                                            Khôi phục
                                          </button>
                                        </div>
                                      ) : needsEdit ? (
                                        <div className="manual-resolve-box">
                                          <div className="manual-resolve-top">
                                            <span className="badge-error">{item.statusNote}</span>
                                            <button
                                              type="button"
                                              className="inline-mini-btn skip"
                                              onClick={() => handleToggleIgnoreExcelRow(item.uid)}
                                              title="Bỏ qua học sinh này"
                                            >
                                              Bỏ qua
                                            </button>
                                          </div>
                                          <select
                                            className="inline-candidate-select"
                                            value=""
                                            onChange={e =>
                                              handleSelectCandidateForRow(item.uid, e.target.value)
                                            }
                                          >
                                            <option value="">-- Chọn học sinh đúng --</option>
                                            {(item.candidates || []).map(c => (
                                              <option key={c.mahs} value={c.mahs}>
                                                {c.mahs} - {c.hoten} ({c.tenlop})
                                              </option>
                                            ))}
                                            <option value="__SEARCH_ALL__">
                                              🔍 Tìm trong toàn trường...
                                            </option>
                                          </select>
                                        </div>
                                      ) : item.inCurrent ? (
                                        <span className="badge-already-enrolled">Đã trong lớp</span>
                                      ) : item.blockedByRule ? (
                                        <span
                                          className={
                                            item.blockType === 'wrong_grade'
                                              ? 'badge-error'
                                              : 'badge-enrolled-other'
                                          }
                                          title={item.blockTooltip || item.statusNote}
                                        >
                                          {item.statusNote}
                                        </span>
                                      ) : item.isValid ? (
                                        <span
                                          className="badge-selected"
                                          title={
                                            item.inOther
                                              ? `Đã học: ${item.otherClassName}`
                                              : undefined
                                          }
                                        >
                                          Sẵn sàng thêm
                                        </span>
                                      ) : (
                                        <span className="badge-error">{item.statusNote}</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </CardBody>
              </Card>
            )}

            {/* DANH SÁCH HỌC SINH HIỆN TẠI CỦA LỚP NGOẠI KHÓA */}
            <Card>
              <CardBody>
                <div className="flex-row items-center justify-between mb-3 flex-wrap gap-2">
                  <div className="flex-row items-center gap-2">
                    <h3 className="section-title text-base font-bold m-0" style={{ color: 'var(--text-color)' }}>
                      Danh sách học sinh lớp "{selectedClass[cfg.classField] || selectedClass.name}"
                    </h3>
                    <span className="count-badge">{enrolledStudents.length} học sinh</span>
                  </div>

                  {selectedEnrolledIds.size > 0 && (
                    <div className="enrolled-batch-actions flex-row items-center gap-2">
                      <Button
                        size="sm"
                        onClick={handleOpenTransferMultiple}
                        className="transfer-batch-btn"
                        style={{ background: '#8b5cf6', color: '#fff' }}
                      >
                        <ArrowRightLeft size={14} style={{ marginRight: '4px' }} />
                        Chuyển {selectedEnrolledIds.size} HS sang lớp khác
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleRemoveMultiple}
                        disabled={isDeleting}
                        style={{ color: '#ef4444', borderColor: '#ef4444' }}
                      >
                        <Trash2 size={14} style={{ marginRight: '4px' }} />
                        Xóa {selectedEnrolledIds.size} HS đã chọn
                      </Button>
                    </div>
                  )}
                </div>

                {enrolledStudents.length > 5 && (
                  <div className="search-bar-wrapper mb-3">
                    <Search size={16} className="search-icon" />
                    <input
                      type="text"
                      className="search-extra-input"
                      placeholder="Tìm kiếm trong danh sách lớp..."
                      value={enrolledSearch}
                      onChange={(e) => setEnrolledSearch(e.target.value)}
                    />
                  </div>
                )}

                {loadingEnrolled ? (
                  <div className="py-4 text-center text-muted">Đang tải danh sách học sinh...</div>
                ) : filteredEnrolled.length === 0 ? (
                  <div className="py-4 text-center text-muted text-sm">
                    {enrolledSearch ? 'Không tìm thấy học sinh phù hợp' : 'Lớp này chưa có học sinh nào. Hãy sử dụng "Chọn từ danh sách" hoặc "Nhập từ Excel" ở trên để thêm học sinh.'}
                  </div>
                ) : (
                  <div className="students-selection-table-wrapper">
                    <table className="extra-students-table">
                      <thead>
                        <tr>
                          <th style={{ width: '48px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={selectedEnrolledIds.size === filteredEnrolled.length && filteredEnrolled.length > 0}
                              onChange={() => {
                                if (selectedEnrolledIds.size === filteredEnrolled.length) {
                                  setSelectedEnrolledIds(new Set());
                                } else {
                                  setSelectedEnrolledIds(new Set(filteredEnrolled.map(s => s.id)));
                                }
                              }}
                              className="custom-checkbox"
                            />
                          </th>
                          <th style={{ width: '56px', textAlign: 'center' }}>STT</th>
                          <th style={{ width: '120px' }}>Mã HS</th>
                          <th>Họ và tên</th>
                          <th style={{ width: '90px', textAlign: 'center' }}>Lớp</th>
                          <th style={{ width: '100px', textAlign: 'center' }}>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredEnrolled.map((st, idx) => (
                          <tr key={st.id} className={selectedEnrolledIds.has(st.id) ? 'selected-row' : ''}>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={selectedEnrolledIds.has(st.id)}
                                onChange={() => toggleSelectEnrolled(st.id)}
                                className="custom-checkbox"
                              />
                            </td>
                            <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                            <td className="font-semibold">{st.mahs}</td>
                            <td>{st.hoten}</td>
                            <td style={{ textAlign: 'center' }}>
                              <span className="class-badge-mini">{st.tenlop}</span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <div className="table-actions-cell">
                                <button
                                  type="button"
                                  className="transfer-row-btn"
                                  onClick={() => handleOpenTransferSingle(st)}
                                  title={`Chuyển sang ${cfg.classNoun} khác`}
                                >
                                  <ArrowRightLeft size={16} />
                                </button>
                                <button
                                  type="button"
                                  className="delete-row-btn"
                                  onClick={() => handleRemoveSingle(st)}
                                  title={`Xóa khỏi ${cfg.classNoun}`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>
          </>
        )}
      </div>

      {/* Modal Chuyển Lớp Ngoại Khóa */}
      {isTransferModalOpen && (
        <div className="modal-overlay" onClick={handleCloseTransfer}>
          <div className="modal-content transfer-modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 'min(520px, calc(100vw - 20px))' }}>
            <div className="modal-header">
              <div className="flex-row items-center gap-2">
                <div className="transfer-icon-badge">
                  <ArrowRightLeft size={18} color="#8b5cf6" />
                </div>
                <div>
                  <h3 className="text-base font-bold m-0" style={{ color: 'var(--text-color)' }}>
                    Chuyển {cfg.classNoun}
                  </h3>
                  <p className="text-xs text-muted m-0">
                    Đang chọn {studentsToTransfer.length} học sinh để chuyển
                  </p>
                </div>
              </div>
              <button type="button" className="close-modal-btn" onClick={handleCloseTransfer} disabled={transferSaving}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body py-4">
              {transferError && (
                <div className="extra-alert error-alert mb-3">
                  <AlertCircle size={16} />
                  <span>{transferError}</span>
                </div>
              )}

              {!transferError && transferConflictStudents.length > 0 && targetTransferClassId && (
                <div className="extra-alert error-alert mb-3">
                  <AlertCircle size={16} />
                  <span>
                    {transferConflictStudents.length === 1
                      ? `Học sinh ${transferConflictStudents[0].hoten} (${transferConflictStudents[0].mahs}) đã có trong lớp "${extraClassesById.get(targetTransferClassId)?.[cfg.classField] || extraClassesById.get(targetTransferClassId)?.name}". Không thể chuyển lớp.`
                      : `Có ${transferConflictStudents.length} học sinh đã tồn tại trong lớp "${extraClassesById.get(targetTransferClassId)?.[cfg.classField] || extraClassesById.get(targetTransferClassId)?.name}". Không thể chuyển lớp.`}
                  </span>
                </div>
              )}

              {/* Lộ trình chuyển: Lớp hiện tại -> Lớp mới */}
              <div className="transfer-route-box mb-3">
                <div className="route-class-node">
                  <span className="route-node-label">Lớp hiện tại</span>
                  <strong className="route-node-value">{selectedClass?.[cfg.classField] || selectedClass?.name}</strong>
                </div>
                <div className="route-arrow-icon">
                  <ArrowRight size={20} color="#8b5cf6" />
                </div>
                <div className="route-class-node">
                  <span className="route-node-label">Lớp chuyển đến</span>
                  <strong className="route-node-value" style={{ color: '#8b5cf6' }}>
                    {targetTransferClassId 
                      ? (extraClasses.find(c => c.id === targetTransferClassId)?.[cfg.classField] || extraClasses.find(c => c.id === targetTransferClassId)?.name)
                      : 'Chưa chọn'}
                  </strong>
                </div>
              </div>

              {/* Dropdown chọn lớp chuyển đến */}
              <div className="input-group mb-3 full-width">
                <label className="input-label required-label font-semibold">Chọn {cfg.classNoun} chuyển đến</label>
                {availableTransferClasses.length === 0 ? (
                  <div className="extra-alert warning-alert">
                    <AlertCircle size={16} />
                    <span>
                      {cfg.enforceLinkedRules
                        ? `Không có ${cfg.classNoun} nào khác cùng khối và cùng tên lớp với "${selectedClass?.[cfg.classField] || selectedClass?.name}" để chuyển đến.`
                        : `Chưa có ${cfg.classNoun} khác trong hệ thống để chuyển đến. Hãy tạo thêm ${cfg.classNoun} mới trước.`}
                    </span>
                  </div>
                ) : (
                  <Select
                    value={targetTransferClassId}
                    onChange={(e) => {
                      setTargetTransferClassId(e.target.value);
                      setTransferError('');
                    }}
                    options={[
                      { value: '', label: `-- Chọn ${cfg.classNoun} chuyển đến --` },
                      ...availableTransferClasses.map(c => ({
                        value: c.id,
                        label: c[cfg.classField] || c.name
                      }))
                    ]}
                  />
                )}
              </div>

              {/* Danh sách học sinh chuyển */}
              <div className="transfer-students-preview">
                <label className="input-label font-semibold mb-2" style={{ display: 'block' }}>
                  Danh sách học sinh sẽ chuyển ({studentsToTransfer.length}):
                </label>
                <div className="transfer-chips-scroll">
                  {studentsToTransfer.map((st) => {
                    const isConflict = transferConflictMahsSet.has(
                      (st.mahs || '').trim().toUpperCase()
                    );
                    return (
                      <div
                        key={st.id || st.mahs}
                        className={`transfer-student-chip ${isConflict ? 'conflict-chip' : ''}`}
                        title={isConflict ? 'Học sinh đã có trong lớp chuyển đến' : undefined}
                      >
                        <span className="chip-mahs">{st.mahs}</span>
                        <span className="chip-name">{st.hoten}</span>
                        {st.tenlop && <span className="chip-lop">({st.tenlop})</span>}
                        {isConflict && <span className="chip-conflict-tag">Đã có ở lớp đích</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="modal-footer flex-row justify-end gap-2 pt-3 border-t">
              <Button variant="secondary" onClick={handleCloseTransfer} disabled={transferSaving}>
                Hủy
              </Button>
              <Button
                onClick={handleConfirmTransfer}
                disabled={
                  transferSaving ||
                  !targetTransferClassId ||
                  studentsToTransfer.length === 0 ||
                  transferConflictStudents.length > 0
                }
                style={{ background: '#8b5cf6', color: '#fff' }}
              >
                <ArrowRightLeft size={16} style={{ marginRight: '6px' }} />
                {transferSaving ? 'Đang chuyển...' : `Xác nhận chuyển ${studentsToTransfer.length} học sinh`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal chọn học sinh thủ công cho dòng Excel chưa xác định Mã HS */}
      {pickerTargetRow && (
        <div className="modal-overlay" onClick={() => setPickerTargetRow(null)}>
          <div
            className="modal-content transfer-modal-card"
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: 'min(540px, calc(100vw - 20px))' }}
          >
            <div className="modal-header">
              <div>
                <h3 className="text-base font-bold m-0" style={{ color: 'var(--text-primary)' }}>
                  Chọn học sinh khớp với dữ liệu Excel
                </h3>
                <p className="text-xs text-muted m-0">
                  File Excel: <strong>{pickerTargetRow.excelHoten || '---'}</strong>
                  {pickerTargetRow.excelTenlop ? ` • Lớp ${pickerTargetRow.excelTenlop}` : ''}
                  {pickerTargetRow.targetClassName ? ` → Lớp ${pickerTargetRow.targetClassName}` : ''}
                </p>
              </div>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setPickerTargetRow(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body py-3">
              <div className="search-bar-wrapper mb-3">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  className="search-extra-input"
                  placeholder="Nhập tên, mã HS hoặc tên lớp để tìm..."
                  value={pickerSearch}
                  onChange={e => setPickerSearch(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="picker-student-list">
                {pickerFilteredStudents.length === 0 ? (
                  <div className="py-4 text-center text-muted text-sm">
                    Không tìm thấy học sinh phù hợp.
                  </div>
                ) : (
                  pickerFilteredStudents.map(st => (
                    <button
                      key={st.id || st.mahs}
                      type="button"
                      className="picker-student-item"
                      onClick={() => {
                        handleSelectCandidateForRow(pickerTargetRow.uid, st.mahs);
                        setPickerTargetRow(null);
                      }}
                    >
                      <div className="picker-student-main">
                        <span className="picker-mahs">{st.mahs}</span>
                        <span className="picker-hoten">{st.hoten}</span>
                      </div>
                      <span className="class-badge-mini">{st.tenlop}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="modal-footer flex-row justify-end gap-2 pt-3 border-t">
              <Button variant="secondary" onClick={() => setPickerTargetRow(null)}>
                Đóng
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
