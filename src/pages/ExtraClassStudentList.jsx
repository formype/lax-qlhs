import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { 
  fetchExtraClasses, 
  fetchLinkedSubjects,
  fetchAllExtraClassStudents, 
  fetchAllLinkedClassStudents,
  fetchStudents,
  fetchClasses,
  sortExtraClassStudents,
  compareClassNames,
  isStudentDroppedOut,
  parseLinkedClassParts
} from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { 
  Users, 
  FileSpreadsheet, 
  Search, 
  Sparkles, 
  Download, 
  X
} from 'lucide-react';
import { format } from 'date-fns';
import * as XLSX from 'xlsx';
import './ExtraClassStudentList.css';

const LIST_MODE_CONFIG = {
  extra: {
    pageTitle: 'Danh sách học sinh ngoại khóa',
    classNoun: 'môn ngoại khóa',
    classTitlePrefix: 'Lớp ngoại khóa',
    classField: 'tenlopngoaikhoa',
    enrollmentIdField: 'extraClassId',
    enrollmentNameField: 'extraClassName',
    teacherSubjectColumn: 'Môn ngoại khóa',
    teacherHeadingPrefix: 'Học sinh ngoại khóa',
    exportAllBtnLabel: 'Xuất Excel tất cả các môn',
    exportSingleBtnLabel: 'Xuất môn này',
    exportAllFilenamePrefix: 'Danh_sach_hoc_sinh_ngoai_khoa',
    exportSheetTitlePrefix: 'DANH SÁCH HỌC SINH HỌC NGOẠI KHÓA MÔN',
    exportTeacherTitlePrefix: 'DANH SÁCH HỌC SINH HỌC NGOẠI KHÓA LỚP',
    exportTeacherFilenamePrefix: 'Danh_sach_HS_ngoai_khoa_Lop',
    fetchClassesFn: fetchExtraClasses,
    fetchEnrollmentsFn: fetchAllExtraClassStudents,
    sortClassesByName: false,
    enableGradeNameFilters: false
  },
  linked: {
    pageTitle: 'Danh sách học sinh các lớp liên kết',
    classNoun: 'lớp liên kết',
    classTitlePrefix: 'Lớp liên kết',
    classField: 'tenmonhoc',
    enrollmentIdField: 'linkedClassId',
    enrollmentNameField: 'linkedClassName',
    teacherSubjectColumn: 'Lớp liên kết',
    teacherHeadingPrefix: 'Học sinh lớp liên kết',
    exportAllBtnLabel: 'Xuất Excel các lớp',
    exportSingleBtnLabel: 'Xuất lớp này',
    exportAllFilenamePrefix: 'Danh_sach_hoc_sinh_lop_lien_ket',
    exportSheetTitlePrefix: 'DANH SÁCH HỌC SINH LỚP LIÊN KẾT',
    exportTeacherTitlePrefix: 'DANH SÁCH HỌC SINH LỚP LIÊN KẾT LỚP',
    exportTeacherFilenamePrefix: 'Danh_sach_HS_lop_lien_ket_Lop',
    fetchClassesFn: fetchLinkedSubjects,
    fetchEnrollmentsFn: fetchAllLinkedClassStudents,
    sortClassesByName: true,
    enableGradeNameFilters: true
  }
};

const extractGradeLabelFromClassName = (rawName) => {
  const { grade } = parseLinkedClassParts(rawName);
  return grade ? `Khối ${grade}` : 'all';
};

export function ExtraClassStudentList({ mode = 'extra' }) {
  const cfg = LIST_MODE_CONFIG[mode] || LIST_MODE_CONFIG.extra;
  const { user } = useAuth();
  const navigate = useNavigate();

  // Role permissions check: admin, vip-admin, giamthi, giaovien
  const isAdmin = user?.role?.includes('admin') || user?.role?.includes('vip-admin');
  const isGiamthi = user?.role?.includes('giamthi');
  const isGiaoVienOnly = Boolean(user?.role?.includes('giaovien') && !isAdmin && !isGiamthi);
  const isAuthorized = Boolean(isAdmin || isGiamthi || user?.role?.includes('giaovien'));

  const [extraClasses, setExtraClasses] = useState([]);
  const [viewMode, setViewMode] = useState('subject'); // 'subject' (theo lớp liên kết/ngoại khóa) | 'regular' (theo lớp chính khóa)
  const [targetGradeFilter, setTargetGradeFilter] = useState('all');
  const [targetNameFilter, setTargetNameFilter] = useState('all');
  const [regularClassesList, setRegularClassesList] = useState([]);
  const [regularGradeFilter, setRegularGradeFilter] = useState('all');
  const [selectedRegularClassName, setSelectedRegularClassName] = useState('');
  const [allStudents, setAllStudents] = useState([]);
  const [regularStudentsList, setRegularStudentsList] = useState([]);
  const [homeroomClass, setHomeroomClass] = useState(user?.teacherClass || '');
  const [droppedSet, setDroppedSet] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [exporting, setExporting] = useState(false);

  const isHomeroomRosterView = Boolean(isGiaoVienOnly || (cfg.enableGradeNameFilters && viewMode === 'regular'));

  useEffect(() => {
    if (!isAuthorized) {
      alert('Bạn không có quyền truy cập vào chức năng này!');
      navigate('/', { replace: true });
      return;
    }

    const loadData = async () => {
      try {
        setLoading(true);
        const [classesDataRaw, studentsData, regularStudents, regularClassesRaw] = await Promise.all([
          cfg.fetchClassesFn(),
          cfg.fetchEnrollmentsFn(),
          fetchStudents(),
          (isGiaoVienOnly || cfg.enableGradeNameFilters) ? fetchClasses() : Promise.resolve([])
        ]);

        const classesData = cfg.sortClassesByName
          ? [...classesDataRaw].sort((a, b) =>
              (a[cfg.classField] || a.name || '').localeCompare(b[cfg.classField] || b.name || '', 'vi', {
                numeric: true,
                sensitivity: 'base'
              })
            )
          : classesDataRaw;

        const regularClassesSorted = [...(regularClassesRaw || [])].sort((a, b) =>
          compareClassNames(a.tenlop || '', b.tenlop || '')
        );

        const matchedHomeroom = isGiaoVienOnly
          ? regularClassesSorted.find(c => c.homeroomTeacherId === user?.id)?.tenlop || user?.teacherClass || ''
          : '';
        if (isGiaoVienOnly) {
          setHomeroomClass(matchedHomeroom);
        }

        const dSet = new Set();
        (regularStudents || []).forEach(st => {
          if (isStudentDroppedOut(st)) {
            if (st.id) dSet.add(st.id);
            if (st.mahs) dSet.add(st.mahs.trim().toUpperCase());
          }
        });
        setDroppedSet(dSet);
        setExtraClasses(classesData);
        setRegularClassesList(regularClassesSorted);
        setViewMode('subject');
        setTargetGradeFilter('all');
        setTargetNameFilter('all');
        setRegularGradeFilter('all');
        setSelectedRegularClassName(regularClassesSorted[0]?.tenlop || '');
        setAllStudents(studentsData);
        setRegularStudentsList(regularStudents || []);

        // Mặc định chọn lớp đầu tiên cho admin / giám thị
        if (!isGiaoVienOnly && classesData.length > 0) {
          setSelectedClassId(classesData[0].id);
        } else {
          setSelectedClassId('');
        }
      } catch (error) {
        console.error(`Lỗi tải ${cfg.pageTitle}:`, error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isAuthorized, isGiaoVienOnly, user?.id, user?.teacherClass, navigate, mode]);

  // Grade & class-name filtering for linked classes
  const targetGradeCounts = useMemo(() => {
    if (!cfg.enableGradeNameFilters) return [];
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
  }, [extraClasses, cfg.enableGradeNameFilters, cfg.classField]);

  const classesInTargetGrade = useMemo(() => {
    if (!cfg.enableGradeNameFilters || targetGradeFilter === 'all') return extraClasses;
    return extraClasses.filter(
      c => extractGradeLabelFromClassName(c[cfg.classField] || c.name) === targetGradeFilter
    );
  }, [extraClasses, targetGradeFilter, cfg.enableGradeNameFilters, cfg.classField]);

  const targetNameCounts = useMemo(() => {
    if (!cfg.enableGradeNameFilters) return [];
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
  }, [classesInTargetGrade, cfg.enableGradeNameFilters, cfg.classField]);

  const filteredTargetClasses = useMemo(() => {
    if (!cfg.enableGradeNameFilters || targetNameFilter === 'all') {
      return classesInTargetGrade;
    }
    return classesInTargetGrade.filter(c => {
      const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
      return classGroupName.toUpperCase() === targetNameFilter.toUpperCase();
    });
  }, [classesInTargetGrade, targetNameFilter, cfg.enableGradeNameFilters, cfg.classField]);

  const handleTargetGradeChange = (nextGrade) => {
    setTargetGradeFilter(nextGrade);
    const inGrade = nextGrade === 'all'
      ? extraClasses
      : extraClasses.filter(c => extractGradeLabelFromClassName(c[cfg.classField] || c.name) === nextGrade);

    let matching = inGrade;
    if (targetNameFilter !== 'all') {
      const byName = inGrade.filter(c => {
        const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
        return classGroupName.toUpperCase() === targetNameFilter.toUpperCase();
      });
      if (byName.length > 0) {
        matching = byName;
      } else {
        setTargetNameFilter('all');
      }
    }

    if (matching.length > 0 && !matching.some(c => c.id === selectedClassId)) {
      setSelectedClassId(matching[0].id);
      setSearchQuery('');
    }
  };

  const handleTargetNameChange = (e) => {
    const nextName = e.target.value;
    setTargetNameFilter(nextName);
    const matching = nextName === 'all'
      ? classesInTargetGrade
      : classesInTargetGrade.filter(c => {
          const { classGroupName } = parseLinkedClassParts(c[cfg.classField] || c.name);
          return classGroupName.toUpperCase() === nextName.toUpperCase();
        });
    if (matching.length > 0 && !matching.some(c => c.id === selectedClassId)) {
      setSelectedClassId(matching[0].id);
      setSearchQuery('');
    }
  };

  // Grade & class filtering for regular homeroom classes ("Theo lớp chính khóa" mode)
  const regularGradeCounts = useMemo(() => {
    if (!cfg.enableGradeNameFilters) return [];
    const counts = new Map();
    regularClassesList.forEach(c => {
      const rawKhoi = String(c.khoi || '').trim();
      const label = rawKhoi
        ? (rawKhoi.startsWith('Khối') ? rawKhoi : `Khối ${rawKhoi}`)
        : extractGradeLabelFromClassName(c.tenlop);
      if (label && label !== 'all') {
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }))
      .map(([grade, count]) => ({ grade, count }));
  }, [regularClassesList, cfg.enableGradeNameFilters]);

  const filteredRegularClasses = useMemo(() => {
    if (!cfg.enableGradeNameFilters || regularGradeFilter === 'all') return regularClassesList;
    return regularClassesList.filter(c => {
      const rawKhoi = String(c.khoi || '').trim();
      const label = rawKhoi
        ? (rawKhoi.startsWith('Khối') ? rawKhoi : `Khối ${rawKhoi}`)
        : extractGradeLabelFromClassName(c.tenlop);
      return label === regularGradeFilter;
    });
  }, [regularClassesList, regularGradeFilter, cfg.enableGradeNameFilters]);

  const handleRegularGradeChange = (nextGrade) => {
    setRegularGradeFilter(nextGrade);
    const matching = nextGrade === 'all'
      ? regularClassesList
      : regularClassesList.filter(c => {
          const rawKhoi = String(c.khoi || '').trim();
          const label = rawKhoi
            ? (rawKhoi.startsWith('Khối') ? rawKhoi : `Khối ${rawKhoi}`)
            : extractGradeLabelFromClassName(c.tenlop);
          return label === nextGrade;
        });
    if (matching.length > 0 && !matching.some(c => c.tenlop === selectedRegularClassName)) {
      setSelectedRegularClassName(matching[0].tenlop);
      setSearchQuery('');
    }
  };

  // Map extraClassId / linkedClassId -> class name
  const extraClassNameMap = useMemo(() => {
    const map = {};
    extraClasses.forEach(cls => {
      map[cls.id] = cls[cfg.classField] || cls.name || `Chưa rõ ${cfg.classNoun}`;
    });
    return map;
  }, [extraClasses, cfg.classField, cfg.classNoun]);

  // Selected class object (admin / giám thị view)
  const selectedClass = useMemo(() => {
    return extraClasses.find(c => c.id === selectedClassId) || null;
  }, [extraClasses, selectedClassId]);

  // Group all students by classId (admin / giám thị view)
  const studentsByClass = useMemo(() => {
    const map = {};
    extraClasses.forEach(cls => {
      map[cls.id] = [];
    });

    allStudents.forEach(st => {
      const clsId = st[cfg.enrollmentIdField] || st.extraClassId;
      if (clsId) {
        if (!map[clsId]) {
          map[clsId] = [];
        }
        map[clsId].push(st);
      }
    });

    // Sort students in each class: lớp ascending, then mahs ascending
    Object.keys(map).forEach(clsId => {
      map[clsId] = sortExtraClassStudents(map[clsId]);
    });

    return map;
  }, [extraClasses, allStudents, cfg.enrollmentIdField]);

  // Pre-index enrollments by mahs & studentId for regular-class roster view
  const enrolledSubjectsLookup = useMemo(() => {
    const byMahs = new Map();
    const byStudentId = new Map();

    allStudents.forEach(item => {
      const clsId = item[cfg.enrollmentIdField] || item.extraClassId;
      const clsFallbackName = item[cfg.enrollmentNameField] || item.extraClassName;
      const subjectName = extraClassNameMap[clsId] || clsFallbackName || `Chưa rõ ${cfg.classNoun}`;
      const mahsKey = (item.mahs || '').trim().toUpperCase();
      if (mahsKey) {
        if (!byMahs.has(mahsKey)) byMahs.set(mahsKey, []);
        if (!byMahs.get(mahsKey).includes(subjectName)) {
          byMahs.get(mahsKey).push(subjectName);
        }
      }
      if (item.studentId) {
        if (!byStudentId.has(item.studentId)) byStudentId.set(item.studentId, []);
        if (!byStudentId.get(item.studentId).includes(subjectName)) {
          byStudentId.get(item.studentId).push(subjectName);
        }
      }
    });

    return { byMahs, byStudentId };
  }, [allStudents, extraClassNameMap, cfg.enrollmentIdField, cfg.enrollmentNameField, cfg.classNoun]);

  const buildRosterForRegularClass = (targetClassName) => {
    const normClass = (targetClassName || '').trim().toLowerCase();
    if (!normClass) return [];

    const roster = regularStudentsList
      .filter(st => (st.tenlop || st.lop || '').trim().toLowerCase() === normClass)
      .map(st => {
        const mahsKey = (st.mahs || '').trim().toUpperCase();
        const subjects = [];
        if (mahsKey && enrolledSubjectsLookup.byMahs.has(mahsKey)) {
          subjects.push(...enrolledSubjectsLookup.byMahs.get(mahsKey));
        }
        if (st.id && enrolledSubjectsLookup.byStudentId.has(st.id)) {
          enrolledSubjectsLookup.byStudentId.get(st.id).forEach(sub => {
            if (!subjects.includes(sub)) subjects.push(sub);
          });
        }
        const sortedSubjects = [...subjects].sort((a, b) =>
          a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' })
        );
        const isEnrolled = sortedSubjects.length > 0;
        return {
          ...st,
          isEnrolled,
          enrolledSubjects: sortedSubjects,
          extraClassName: isEnrolled ? sortedSubjects.join(', ') : 'Chưa tham gia'
        };
      });

    return sortExtraClassStudents(roster);
  };

  const activeRegularClassName = isGiaoVienOnly ? homeroomClass : selectedRegularClassName;

  // Full regular class roster joined with enrollment status (homeroom teacher view OR admin "Theo lớp chính khóa" view)
  const teacherClassStudents = useMemo(() => {
    if (!isHomeroomRosterView) return [];
    return buildRosterForRegularClass(activeRegularClassName);
  }, [isHomeroomRosterView, activeRegularClassName, regularStudentsList, enrolledSubjectsLookup]);

  const teacherEnrolledCount = useMemo(
    () => teacherClassStudents.filter(st => st.isEnrolled).length,
    [teacherClassStudents]
  );

  // Students for the currently active view
  const currentClassStudents = useMemo(() => {
    if (isHomeroomRosterView) return teacherClassStudents;
    if (!selectedClassId) return [];
    return studentsByClass[selectedClassId] || [];
  }, [isHomeroomRosterView, teacherClassStudents, studentsByClass, selectedClassId]);

  // Filtered students by search query
  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return currentClassStudents;
    const q = searchQuery.trim().toLowerCase();
    return currentClassStudents.filter(s =>
      (s.hoten || '').toLowerCase().includes(q) ||
      (s.mahs || '').toLowerCase().includes(q) ||
      (isHomeroomRosterView ? (s.extraClassName || '') : (s.tenlop || s.lop || '')).toLowerCase().includes(q)
    );
  }, [currentClassStudents, searchQuery, isHomeroomRosterView]);

  // Dropdown options (admin / giám thị view)
  const classSelectOptions = useMemo(() => {
    return filteredTargetClasses.map(c => ({
      value: c.id,
      label: cfg.enableGradeNameFilters
        ? (c[cfg.classField] || c.name)
        : `${cfg.classTitlePrefix}: ${c[cfg.classField] || c.name}`
    }));
  }, [filteredTargetClasses, cfg.enableGradeNameFilters, cfg.classField, cfg.classTitlePrefix]);

  // Export Excel: Mỗi lớp là 1 sheet (supports both "Theo lớp liên kết" & "Theo lớp chính khóa")
  const handleExportAllToExcel = () => {
    if (!isGiaoVienOnly && cfg.enableGradeNameFilters && viewMode === 'regular') {
      if (filteredRegularClasses.length === 0) {
        alert('Không có lớp chính khóa nào để xuất!');
        return;
      }
      try {
        setExporting(true);
        const wb = XLSX.utils.book_new();
        let sheetCount = 0;

        filteredRegularClasses.forEach(cls => {
          const regName = cls.tenlop || '';
          const roster = buildRosterForRegularClass(regName);
          if (roster.length === 0) return;

          const wsData = [
            [`${cfg.exportTeacherTitlePrefix} ${regName.toUpperCase()}`],
            [],
            ['STT', 'Mã HS', 'Họ và tên học sinh', cfg.teacherSubjectColumn]
          ];
          roster.forEach((st, idx) => {
            wsData.push([idx + 1, st.mahs || '', st.hoten || '', st.extraClassName || '']);
          });

          const ws = XLSX.utils.aoa_to_sheet(wsData);
          ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 30 }, { wch: 34 }];
          ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];

          let safeSheetName = `Lop_${regName.replace(/[:\\/?*[\]]/g, '').trim()}`.slice(0, 31);
          let finalSheetName = safeSheetName;
          let counter = 1;
          while (wb.SheetNames.includes(finalSheetName)) {
            finalSheetName = `${safeSheetName.slice(0, 27)}_${counter++}`;
          }
          XLSX.utils.book_append_sheet(wb, ws, finalSheetName);
          sheetCount++;
        });

        if (sheetCount === 0) {
          alert('Không có dữ liệu học sinh để xuất!');
          return;
        }

        const dateStr = format(new Date(), 'dd_MM_yyyy');
        XLSX.writeFile(wb, `${cfg.exportAllFilenamePrefix}_theo_lop_chinh_khoa_${dateStr}.xlsx`);
      } catch (error) {
        console.error('Lỗi khi xuất file Excel:', error);
        alert('Có lỗi xảy ra khi tạo file Excel: ' + (error.message || error));
      } finally {
        setExporting(false);
      }
      return;
    }

    const classesToExport = cfg.enableGradeNameFilters ? filteredTargetClasses : extraClasses;
    if (!classesToExport || classesToExport.length === 0) {
      alert(`Không có ${cfg.classNoun} nào để xuất!`);
      return;
    }

    try {
      setExporting(true);
      const wb = XLSX.utils.book_new();
      let sheetCount = 0;

      classesToExport.forEach(cls => {
        const clsName = cls[cfg.classField] || cls.name || cfg.classTitlePrefix;
        const clsStudents = studentsByClass[cls.id] || [];
        if (isGiaoVienOnly && clsStudents.length === 0) {
          return;
        }

        const wsData = [
          [`${cfg.exportSheetTitlePrefix} ${clsName.toUpperCase()}`],
          [],
          ['STT', 'Họ và tên học sinh', 'Lớp']
        ];

        clsStudents.forEach((st, idx) => {
          wsData.push([
            idx + 1,
            st.hoten || '',
            st.tenlop || st.lop || ''
          ]);
        });

        const ws = XLSX.utils.aoa_to_sheet(wsData);

        ws['!cols'] = [
          { wch: 8 },
          { wch: 30 },
          { wch: 15 }
        ];

        ws['!merges'] = [
          { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }
        ];

        let safeSheetName = clsName
          .replace(/[:\\/?*\[\]]/g, '')
          .trim()
          .slice(0, 31);
        if (!safeSheetName) {
          safeSheetName = `Lop_${cls.id.slice(0, 6)}`;
        }

        let finalSheetName = safeSheetName;
        let counter = 1;
        while (wb.SheetNames.includes(finalSheetName)) {
          finalSheetName = `${safeSheetName.slice(0, 27)}_${counter++}`;
        }

        XLSX.utils.book_append_sheet(wb, ws, finalSheetName);
        sheetCount++;
      });

      if (sheetCount === 0) {
        alert(`Không có dữ liệu ${cfg.classNoun} để xuất!`);
        return;
      }

      const dateStr = format(new Date(), 'dd_MM_yyyy');
      XLSX.writeFile(wb, `${cfg.exportAllFilenamePrefix}_${dateStr}.xlsx`);
    } catch (error) {
      console.error('Lỗi khi xuất file Excel:', error);
      alert('Có lỗi xảy ra khi tạo file Excel: ' + (error.message || error));
    } finally {
      setExporting(false);
    }
  };

  // Xuất Excel cho riêng lớp đang chọn
  const handleExportCurrentClassToExcel = () => {
    if (!isGiaoVienOnly && cfg.enableGradeNameFilters && viewMode === 'regular') {
      if (!selectedRegularClassName) {
        alert('Vui lòng chọn lớp chính khóa để xuất!');
        return;
      }
      try {
        setExporting(true);
        const wb = XLSX.utils.book_new();
        const wsData = [
          [`${cfg.exportTeacherTitlePrefix} ${selectedRegularClassName.toUpperCase()}`],
          [],
          ['STT', 'Mã HS', 'Họ và tên học sinh', cfg.teacherSubjectColumn]
        ];
        teacherClassStudents.forEach((st, idx) => {
          wsData.push([idx + 1, st.mahs || '', st.hoten || '', st.extraClassName || '']);
        });
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 30 }, { wch: 34 }];
        ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];

        const safeClassName = selectedRegularClassName.replace(/[:\\/?*[\]]/g, '').trim().slice(0, 25) || 'Lop';
        XLSX.utils.book_append_sheet(wb, ws, `Lop_${safeClassName}`.slice(0, 31));
        const dateStr = format(new Date(), 'dd_MM_yyyy');
        XLSX.writeFile(wb, `${cfg.exportTeacherFilenamePrefix}_${safeClassName.replace(/\s+/g, '_')}_${dateStr}.xlsx`);
      } catch (error) {
        console.error('Lỗi khi xuất file Excel:', error);
        alert('Có lỗi xảy ra khi tạo file Excel: ' + (error.message || error));
      } finally {
        setExporting(false);
      }
      return;
    }

    if (!selectedClass) {
      alert(`Vui lòng chọn ${cfg.classNoun} để xuất!`);
      return;
    }

    try {
      setExporting(true);
      const wb = XLSX.utils.book_new();
      const clsName = selectedClass[cfg.classField] || selectedClass.name || cfg.classTitlePrefix;
      const clsStudents = currentClassStudents;

      const wsData = [
        [`${cfg.exportSheetTitlePrefix} ${clsName.toUpperCase()}`],
        [],
        ['STT', 'Họ và tên học sinh', 'Lớp']
      ];

      clsStudents.forEach((st, idx) => {
        wsData.push([
          idx + 1,
          st.hoten || '',
          st.tenlop || st.lop || ''
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [
        { wch: 8 },
        { wch: 30 },
        { wch: 15 }
      ];
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }
      ];

      let safeSheetName = clsName
        .replace(/[:\\/?*\[\]]/g, '')
        .trim()
        .slice(0, 31) || 'Danh_sach';

      XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

      const dateStr = format(new Date(), 'dd_MM_yyyy');
      const safeFileName = safeSheetName.replace(/\s+/g, '_');
      XLSX.writeFile(wb, `Danh_sach_HS_${safeFileName}_${dateStr}.xlsx`);
    } catch (error) {
      console.error('Lỗi khi xuất file Excel:', error);
      alert('Có lỗi xảy ra khi tạo file Excel: ' + (error.message || error));
    } finally {
      setExporting(false);
    }
  };

  // Xuất Excel danh sách học sinh của lớp chủ nhiệm (cho giáo viên)
  const handleExportTeacherClassToExcel = () => {
    if (!homeroomClass) {
      alert('Tài khoản của bạn chưa được phân công lớp chủ nhiệm!');
      return;
    }
    if (teacherClassStudents.length === 0) {
      alert(`Lớp ${homeroomClass} chưa có học sinh nào để xuất!`);
      return;
    }

    try {
      setExporting(true);
      const wb = XLSX.utils.book_new();
      const wsData = [
        [`${cfg.exportTeacherTitlePrefix} ${homeroomClass.toUpperCase()}`],
        [],
        ['STT', 'Mã HS', 'Họ và tên học sinh', cfg.teacherSubjectColumn]
      ];

      teacherClassStudents.forEach((st, idx) => {
        wsData.push([
          idx + 1,
          st.mahs || '',
          st.hoten || '',
          st.extraClassName || ''
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [
        { wch: 8 },
        { wch: 14 },
        { wch: 30 },
        { wch: 32 }
      ];
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }
      ];

      const safeClassName = homeroomClass
        .replace(/[:\\/?*[\]]/g, '')
        .trim()
        .slice(0, 25) || 'Chu_nhiem';

      XLSX.utils.book_append_sheet(wb, ws, `Lop_${safeClassName}`.slice(0, 31));

      const dateStr = format(new Date(), 'dd_MM_yyyy');
      XLSX.writeFile(wb, `${cfg.exportTeacherFilenamePrefix}_${safeClassName.replace(/\s+/g, '_')}_${dateStr}.xlsx`);
    } catch (error) {
      console.error('Lỗi khi xuất file Excel:', error);
      alert('Có lỗi xảy ra khi tạo file Excel: ' + (error.message || error));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="extra-class-student-list-page">
      <Header title={cfg.pageTitle} />

      <div className="extra-list-content">
        {/* Hàng chọn lớp & Các nút xuất Excel (chỉ hiển thị cho admin / giám thị) */}
        {!isGiaoVienOnly && (
          <Card className="class-selector-card">
            <CardBody className="class-selector-body">
              {cfg.enableGradeNameFilters && (
                <div className="list-view-mode-tabs">
                  <button
                    type="button"
                    className={`list-view-mode-btn ${viewMode === 'subject' ? 'active' : ''}`}
                    onClick={() => {
                      setViewMode('subject');
                      setSearchQuery('');
                    }}
                  >
                    <span>Theo lớp liên kết</span>
                  </button>
                  <button
                    type="button"
                    className={`list-view-mode-btn ${viewMode === 'regular' ? 'active' : ''}`}
                    onClick={() => {
                      setViewMode('regular');
                      setSearchQuery('');
                    }}
                  >
                    <span>Theo lớp chính khóa</span>
                  </button>
                </div>
              )}

              {cfg.enableGradeNameFilters && viewMode === 'regular' ? (
                <>
                  {!loading && regularGradeCounts.length > 1 && (
                    <div className="list-grade-pills">
                      <button
                        type="button"
                        className={`list-grade-pill ${regularGradeFilter === 'all' ? 'active' : ''}`}
                        onClick={() => handleRegularGradeChange('all')}
                      >
                        <span>Tất cả</span>
                        <span className="pill-count">({regularClassesList.length})</span>
                      </button>
                      {regularGradeCounts.map(({ grade, count }) => (
                        <button
                          key={grade}
                          type="button"
                          className={`list-grade-pill ${regularGradeFilter === grade ? 'active' : ''}`}
                          onClick={() => handleRegularGradeChange(grade)}
                        >
                          <span>{grade}</span>
                          <span className="pill-count">({count})</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="selector-row">
                    <div className="selector-select-wrapper">
                      {loading ? (
                        <div className="selector-loading-text">Đang tải danh sách lớp chính khóa...</div>
                      ) : filteredRegularClasses.length === 0 ? (
                        <div className="text-muted text-sm">Chưa có lớp chính khóa nào trong hệ thống.</div>
                      ) : (
                        <Select
                          label="Lớp chính khóa"
                          value={selectedRegularClassName}
                          onChange={(e) => {
                            setSelectedRegularClassName(e.target.value);
                            setSearchQuery('');
                          }}
                          options={filteredRegularClasses.map(c => ({
                            value: c.tenlop,
                            label: `Lớp ${c.tenlop}`
                          }))}
                          className="extra-class-dropdown"
                        />
                      )}
                    </div>

                    <div className="export-actions-group">
                      <Button
                        className="export-btn-all"
                        onClick={handleExportAllToExcel}
                        disabled={loading || exporting || filteredRegularClasses.length === 0}
                        title="Xuất 1 file Excel chứa danh sách đăng ký lớp liên kết theo từng lớp chính khóa"
                      >
                        <FileSpreadsheet size={17} />
                        <span>Xuất Excel ({filteredRegularClasses.length} lớp)</span>
                      </Button>

                      {selectedRegularClassName && (
                        <Button
                          variant="secondary"
                          className="export-btn-single"
                          onClick={handleExportCurrentClassToExcel}
                          disabled={loading || exporting}
                          title="Chỉ xuất danh sách của lớp chính khóa đang chọn"
                        >
                          <Download size={16} />
                          <span>{cfg.exportSingleBtnLabel}</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {cfg.enableGradeNameFilters && !loading && extraClasses.length > 0 && targetGradeCounts.length > 1 && (
                    <div className="list-grade-pills">
                      <button
                        type="button"
                        className={`list-grade-pill ${targetGradeFilter === 'all' ? 'active' : ''}`}
                        onClick={() => handleTargetGradeChange('all')}
                      >
                        <span>Tất cả</span>
                        <span className="pill-count">({extraClasses.length})</span>
                      </button>
                      {targetGradeCounts.map(({ grade, count }) => (
                        <button
                          key={grade}
                          type="button"
                          className={`list-grade-pill ${targetGradeFilter === grade ? 'active' : ''}`}
                          onClick={() => handleTargetGradeChange(grade)}
                        >
                          <span>{grade}</span>
                          <span className="pill-count">({count})</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="selector-row">
                    <div className="selector-select-wrapper">
                      {loading ? (
                        <div className="selector-loading-text">Đang tải danh sách {cfg.classNoun}...</div>
                      ) : extraClasses.length === 0 ? (
                        <div className="text-muted text-sm">Chưa có {cfg.classNoun} nào trong hệ thống.</div>
                      ) : cfg.enableGradeNameFilters && targetNameCounts.length > 0 ? (
                        <div className="linked-selector-grid">
                          <Select
                            label="Tên lớp"
                            value={targetNameFilter}
                            onChange={handleTargetNameChange}
                            options={[
                              { value: 'all', label: `Tất cả (${classesInTargetGrade.length})` },
                              ...targetNameCounts.map(({ name, count }) => ({
                                value: name.toUpperCase(),
                                label: `${name} (${count})`
                              }))
                            ]}
                          />
                          <Select
                            label={cfg.classTitlePrefix}
                            value={selectedClassId}
                            onChange={(e) => {
                              setSelectedClassId(e.target.value);
                              setSearchQuery('');
                            }}
                            options={classSelectOptions}
                            className="extra-class-dropdown"
                          />
                        </div>
                      ) : (
                        <Select
                          value={selectedClassId}
                          onChange={(e) => {
                            setSelectedClassId(e.target.value);
                            setSearchQuery('');
                          }}
                          options={classSelectOptions}
                          className="extra-class-dropdown"
                        />
                      )}
                    </div>

                    {/* Nút xuất Excel */}
                    <div className="export-actions-group">
                      <Button
                        className="export-btn-all"
                        onClick={handleExportAllToExcel}
                        disabled={loading || exporting || (cfg.enableGradeNameFilters ? filteredTargetClasses.length === 0 : extraClasses.length === 0)}
                        title={`Xuất 1 file Excel chứa ${cfg.enableGradeNameFilters ? 'các lớp đang lọc' : 'tất cả các môn'}, mỗi lớp là 1 sheet`}
                      >
                        <FileSpreadsheet size={17} />
                        <span>
                          {cfg.enableGradeNameFilters
                            ? `${cfg.exportAllBtnLabel} (${filteredTargetClasses.length})`
                            : cfg.exportAllBtnLabel}
                        </span>
                      </Button>

                      {selectedClass && (
                        <Button
                          variant="secondary"
                          className="export-btn-single"
                          onClick={handleExportCurrentClassToExcel}
                          disabled={loading || exporting}
                          title={`Chỉ xuất danh sách của ${cfg.classNoun} đang chọn`}
                        >
                          <Download size={16} />
                          <span>{cfg.exportSingleBtnLabel}</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </CardBody>
          </Card>
        )}

        {/* Nội dung danh sách học sinh */}
        {loading ? (
          <div className="loading-state-container">
            <div className="loading-spinner" />
            <p>Đang tải dữ liệu học sinh...</p>
          </div>
        ) : !isHomeroomRosterView && !selectedClass ? (
          <div className="empty-state-card">
            <Sparkles size={40} className="empty-icon" />
            <h3>Chưa chọn {cfg.classNoun}</h3>
            <p>Vui lòng chọn một {cfg.classNoun} từ menu phía trên để xem danh sách học sinh.</p>
          </div>
        ) : isHomeroomRosterView && !isGiaoVienOnly && !selectedRegularClassName ? (
          <div className="empty-state-card">
            <Sparkles size={40} className="empty-icon" />
            <h3>Chưa chọn lớp chính khóa</h3>
            <p>Vui lòng chọn một lớp chính khóa phía trên để xem học sinh đã đăng ký các môn liên kết nào.</p>
          </div>
        ) : (
          <Card className="subject-detail-card">
            {/* Header thông tin & thanh tìm kiếm */}
            <div className="subject-detail-header">
              <div className="subject-title-info">
                <div className="subject-icon-box">
                  <Sparkles size={20} color="#8b5cf6" />
                </div>
                <div>
                  <h3 className="subject-heading">
                    {isHomeroomRosterView
                      ? (activeRegularClassName ? `${cfg.teacherHeadingPrefix} - Lớp ${activeRegularClassName}` : `${cfg.teacherHeadingPrefix} - Lớp chủ nhiệm`)
                      : (selectedClass[cfg.classField] || selectedClass.name)}
                  </h3>
                  {isHomeroomRosterView && activeRegularClassName ? (
                    <div className="teacher-stats-pills">
                      <span className="stat-chip">
                        Sĩ số: <strong>{currentClassStudents.length}</strong>
                      </span>
                      <span className="stat-chip enrolled">
                        Tham gia: <strong>{teacherEnrolledCount}</strong>
                      </span>
                      <span className="stat-chip unenrolled">
                        Chưa tham gia: <strong>{currentClassStudents.length - teacherEnrolledCount}</strong>
                      </span>
                      {searchQuery.trim() && (
                        <span className="stat-chip search-hit">
                          Tìm thấy: <strong>{filteredStudents.length}</strong>
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="subject-count-text">
                      Tổng số: <strong>{currentClassStudents.length}</strong> học sinh
                      {isGiaoVienOnly && !homeroomClass && ' • Chưa được phân công lớp chủ nhiệm'}
                      {searchQuery.trim() && ` (Tìm thấy: ${filteredStudents.length})`}
                    </span>
                  )}
                </div>
              </div>

              <div className="header-tools-right">
                {/* Thanh tìm kiếm nhanh */}
                <div className="search-box-wrapper">
                  <Search size={16} className="search-icon" />
                  <input
                    type="text"
                    placeholder={
                      isHomeroomRosterView
                        ? `Tìm theo họ tên, mã HS, ${cfg.classNoun}...`
                        : 'Tìm học sinh theo họ tên, lớp, mã HS...'
                    }
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="search-input-field"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear-button"
                      onClick={() => setSearchQuery('')}
                      title="Xóa tìm kiếm"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {isGiaoVienOnly && (
                  <Button
                    className="export-btn-all export-btn-teacher"
                    onClick={handleExportTeacherClassToExcel}
                    disabled={loading || exporting || teacherClassStudents.length === 0}
                    title={`Xuất danh sách ${cfg.classNoun} lớp chủ nhiệm ra Excel`}
                  >
                    <FileSpreadsheet size={17} />
                    <span>Xuất Excel</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Bảng danh sách học sinh */}
            <CardBody className="subject-detail-body">
              {filteredStudents.length === 0 ? (
                <div className="empty-students-notice">
                  {searchQuery.trim() ? (
                    <p>Không tìm thấy học sinh nào phù hợp với từ khóa "{searchQuery}".</p>
                  ) : isHomeroomRosterView ? (
                    <p>
                      {activeRegularClassName
                        ? `Lớp ${activeRegularClassName} hiện chưa có danh sách học sinh.`
                        : 'Tài khoản của bạn chưa được phân công lớp chủ nhiệm.'}
                    </p>
                  ) : (
                    <p>Chưa có học sinh nào đăng ký {cfg.classNoun} này.</p>
                  )}
                </div>
              ) : (
                <>
                  {/* Bảng desktop / tablet */}
                  <div className="table-responsive-wrapper desktop-only-table">
                    <table className="extra-class-table">
                      <thead>
                        <tr>
                          <th style={{ width: '60px', textAlign: 'center' }}>STT</th>
                          <th style={{ width: '130px' }}>Mã HS</th>
                          <th>Họ và tên học sinh</th>
                          {isHomeroomRosterView ? (
                            <th style={{ minWidth: '170px', textAlign: 'center' }}>{cfg.teacherSubjectColumn}</th>
                          ) : (
                            <th style={{ width: '120px', textAlign: 'center' }}>Lớp</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStudents.map((st, idx) => {
                          const droppedOut = isStudentDroppedOut(st) || droppedSet.has(st.id) || droppedSet.has((st.mahs || '').trim().toUpperCase());
                          return (
                          <tr key={st.id || `${st[cfg.enrollmentIdField] || selectedClassId}_${st.mahs}_${idx}`} style={droppedOut ? { opacity: 0.6 } : undefined}>
                            <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-muted)' }}>
                              {idx + 1}
                            </td>
                            <td>
                              <span className="student-mahs-badge" style={droppedOut ? { textDecoration: 'line-through' } : undefined}>{st.mahs || '---'}</span>
                            </td>
                            <td>
                              <span className="student-name-text" style={droppedOut ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>
                                {st.hoten || '---'}
                              </span>
                              {droppedOut && (
                                <span className="dropped-badge">
                                  Nghỉ bỏ học
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {isHomeroomRosterView ? (
                                cfg.enableGradeNameFilters && st.isEnrolled ? (
                                  <div className="teacher-multi-badges center">
                                    {st.enrolledSubjects.map(sub => (
                                      <span key={sub} className="student-subject-badge">{sub}</span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className={`student-subject-badge ${st.isEnrolled ? '' : 'not-enrolled'}`}>
                                    {st.extraClassName || 'Chưa tham gia'}
                                  </span>
                                )
                              ) : (
                                <span className="student-class-badge">{st.tenlop || st.lop || '---'}</span>
                              )}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Danh sách gọn gàng cho màn hình điện thoại (Samsung, Xiaomi, Oppo, Vivo...) */}
                  <div className="mobile-student-list mobile-only-list">
                    {filteredStudents.map((st, idx) => {
                      const droppedOut = isStudentDroppedOut(st) || droppedSet.has(st.id) || droppedSet.has((st.mahs || '').trim().toUpperCase());
                      return (
                        <div
                          key={`m_${st.id || `${st[cfg.enrollmentIdField] || selectedClassId}_${st.mahs}_${idx}`}`}
                          className={`mobile-student-row ${droppedOut ? 'is-dropped' : ''}`}
                        >
                          <div className="mobile-student-left">
                            <span className="mobile-student-stt">{idx + 1}.</span>
                            <div className="mobile-student-info">
                              <span className="mobile-student-name">{st.hoten || '---'}</span>
                              <div className="mobile-student-sub">
                                <span className="student-mahs-badge mobile-student-mahs">
                                  {st.mahs || '---'}
                                </span>
                                {droppedOut && (
                                  <span className="dropped-badge">Nghỉ bỏ học</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="mobile-student-right">
                            {isHomeroomRosterView ? (
                              cfg.enableGradeNameFilters && st.isEnrolled ? (
                                <div className="teacher-multi-badges right">
                                  {st.enrolledSubjects.map(sub => (
                                    <span key={sub} className="student-subject-badge">{sub}</span>
                                  ))}
                                </div>
                              ) : (
                                <span className={`student-subject-badge ${st.isEnrolled ? '' : 'not-enrolled'}`}>
                                  {st.extraClassName || 'Chưa tham gia'}
                                </span>
                              )
                            ) : (
                              <span className="student-class-badge">{st.tenlop || st.lop || '---'}</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
