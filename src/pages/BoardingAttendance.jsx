import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardBody } from '../components/ui/Card';
import { Select, Input } from '../components/ui/Input';
import { DayPicker, MonthPicker } from '../components/ui/DatePicker';
import { Button } from '../components/ui/Button';
import { fetchAttendanceByTimeRange, fetchStudents, fetchClasses, fetchSystemSettings, updateAttendanceStudent, submitAttendancePendingRequest, approveAttendancePendingRequest, rejectAttendancePendingRequest, createNotification, isStudentDroppedOut } from '../lib/firebase';
import { computeCurrentWeekNumber, computeTimeRangeBounds, createEmptyRangeCache, isRangeCached, mergeDocsIntoCache } from '../lib/timeRange';
import { parseISO, format, addDays, parse, getMonth } from 'date-fns';
import { FileText, Download, XCircle, CheckCircle, Eye, Camera, Upload, X, AlertTriangle, Clock } from 'lucide-react';
import { ProofImagePreview, ABSENCE_REASONS, SICK_REASONS } from '../components/ui/ProofImagePreview';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import './Search.css'; // Reuse core search UI styles
import './AttendanceSearch.css';

const buildFlatBoardingData = (history, studentsData) => {
  const flatData = [];
  (history || []).forEach(att => {
    if (!att.records) return;
    Object.keys(att.records).forEach(studentId => {
      const status = att.records[studentId];
      const student = studentsData.find(s => s.id === studentId);
      if (student) {
        flatData.push({
          id: `${att.id}_${studentId}`,
          date: att.date,
          session: att.session || 'Sáng',
          className: att.className,
          studentId: studentId,
          mahs: student.mahs || '',
          hoten: student.hoten || '',
          khoi: student.khoi || '',
          bantru: student.bantru || false,
          isDroppedOut: isStudentDroppedOut(student),
          status: status,
          reason: att.reasons ? att.reasons[studentId] : (status === 'absent_p' ? 'Việc riêng' : null),
          proofImage: att.proofs ? att.proofs[studentId] : null,
          pendingRequest: att.pendingRequests ? att.pendingRequests[studentId] : null,
          createdBy: att.createdBy || 'Hệ thống',
          updatedBy: att.updatedBy ? att.updatedBy[studentId] : null,
          updatedAt: att.updatedAt
        });
      }
    });
  });
  return flatData;
};

export function BoardingAttendance() {
  const [attendanceData, setAttendanceData] = useState([]);
  const [classes, setClasses] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingRange, setLoadingRange] = useState(false);
  const rangeCacheRef = useRef(createEmptyRangeCache());
  const triedFallbackOpenIdRef = useRef('');
  const [totalBoardingCount, setTotalBoardingCount] = useState(0);
  const [allStudents, setAllStudents] = useState([]);
  
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [proofImage, setProofImage] = useState(null);
  const [updateReason, setUpdateReason] = useState('Việc riêng');
  const [adminTargetStatus, setAdminTargetStatus] = useState('absent_p');
  const [formError, setFormError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const { user } = useAuth();

  const isAdminOrVip = user?.role?.includes('admin') || user?.role?.includes('vip-admin');
  const isGiamthi = user?.role?.includes('giamthi');
  const isGiaovienOnly = user?.role?.includes('giaovien') && !isAdminOrVip && !isGiamthi;

  // Filters state
  const [boardingFilter, setBoardingFilter] = useState('yes'); // yes, no, all
  const [timeFilterType, setTimeFilterType] = useState('day'); // all, day, week, month, semester
  const [timeValueDay, setTimeValueDay] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [timeValueWeek, setTimeValueWeek] = useState('1');
  const [timeValueMonth, setTimeValueMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [timeValueSemester, setTimeValueSemester] = useState('1');
  const dateInputRef = React.useRef(null);
  const monthInputRef = React.useRef(null);

  const [targetFilterType, setTargetFilterType] = useState('all'); // all, grade, class, student_id
  const [targetValueGrade, setTargetValueGrade] = useState('');
  const [targetValueClass, setTargetValueClass] = useState('');
  const [targetValueStudentId, setTargetValueStudentId] = useState('');
  
  const [teacherClass, setTeacherClass] = useState(null);
  const [teacherStudents, setTeacherStudents] = useState([]);

  const location = useLocation();
  const navigate = useNavigate();
  
  const [statusFilter, setStatusFilter] = useState('present'); // all, present, absent
  const [sessionFilter, setSessionFilter] = useState('Sáng'); // Hardcode to Sáng for Boarding Attendance

  const loadRangeBoarding = useCallback(async (range, studentsList, force = false) => {
    if (!range) return;
    const targetStudents = studentsList && studentsList.length > 0 ? studentsList : allStudents;
    if (!force && isRangeCached(rangeCacheRef.current, range)) {
      return;
    }
    setLoadingRange(true);
    try {
      const docs = await fetchAttendanceByTimeRange(range.startDate, range.endDate);
      const merged = mergeDocsIntoCache(rangeCacheRef.current, docs, range);
      setAttendanceData(buildFlatBoardingData(merged, targetStudents));
    } finally {
      setLoadingRange(false);
    }
  }, [allStudents]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      const [studentsData, classesData, sData] = await Promise.all([
        fetchStudents(),
        fetchClasses(),
        fetchSystemSettings()
      ]);

      setClasses(classesData);
      setSettings(sData);
      setAllStudents(studentsData);

      const activeBoarding = studentsData.filter(s => s.bantru && !isStudentDroppedOut(s)).length;
      setTotalBoardingCount(activeBoarding);

      if (sData) {
        setTimeValueWeek(computeCurrentWeekNumber(sData).toString());
      }

      if (isGiaovienOnly) {
         const myClass = classesData.find(c => c.homeroomTeacherId === user?.id);
         const cls = myClass ? myClass.tenlop : '_NONE_';
         setTeacherClass(cls);
         setTeacherStudents(studentsData.filter(s => s.tenlop === cls));
      }

      const initialRange = computeTimeRangeBounds({
        timeFilterType: 'day',
        timeValueDay,
        timeValueWeek,
        timeValueMonth,
        timeValueSemester,
        settings: sData
      });
      await loadRangeBoarding(initialRange, studentsData, true);

      setLoading(false);
    };
    loadData();
  }, []);

  useEffect(() => {
    if (!settings || loading) return;
    const range = computeTimeRangeBounds({
      timeFilterType,
      timeValueDay,
      timeValueWeek,
      timeValueMonth,
      timeValueSemester,
      settings
    });
    if (range) {
      loadRangeBoarding(range, allStudents);
    }
  }, [settings, loading, timeFilterType, timeValueDay, timeValueWeek, timeValueMonth, timeValueSemester, allStudents, loadRangeBoarding]);

  const refreshBoardingData = useCallback(async () => {
    if (!settings) return;
    const range = computeTimeRangeBounds({
      timeFilterType,
      timeValueDay,
      timeValueWeek,
      timeValueMonth,
      timeValueSemester,
      settings
    });
    if (!range) return;
    const studentsData = allStudents.length > 0 ? allStudents : await fetchStudents();
    await loadRangeBoarding(range, studentsData, true);
  }, [settings, timeFilterType, timeValueDay, timeValueWeek, timeValueMonth, timeValueSemester, allStudents, loadRangeBoarding]);

  useEffect(() => {
    const handleExternalUpdate = () => {
      refreshBoardingData();
    };
    window.addEventListener('attendance-updated', handleExternalUpdate);
    return () => window.removeEventListener('attendance-updated', handleExternalUpdate);
  }, [refreshBoardingData]);

  const gradeOptions = useMemo(() => {
    const grades = [...new Set(classes.map(c => c.khoi).filter(Boolean))];
    return grades.sort((a, b) => Number(String(a).replace(/\D/g, '')) - Number(String(b).replace(/\D/g, ''))).map(g => ({ value: g, label: String(g).includes('Khối') ? g : `Khối ${g}` }));
  }, [classes]);

  const classOptions = useMemo(() => {
    let filtered = classes;
    if (targetFilterType === 'grade' && targetValueGrade) {
      filtered = classes.filter(c => c.khoi === targetValueGrade);
    }
    return filtered.map(c => ({ value: c.tenlop, label: c.tenlop }));
  }, [classes, targetFilterType, targetValueGrade]);

  const weekOptions = useMemo(() => {
    if (!settings) return [];
    
    const s1Start = parse(settings.semester1StartDate || '2026-09-07', 'yyyy-MM-dd', new Date());
    const s2Start = parse(settings.semester2StartDate || '2027-01-18', 'yyyy-MM-dd', new Date());
    const s1Weeks = settings.semester1Weeks || 18;
    const s2Weeks = settings.semester2Weeks || 17;
    const totalWeeks = s1Weeks + s2Weeks;

    return Array.from({ length: totalWeeks }, (_, i) => {
      const isHK1 = i < s1Weeks;
      const hk = isHK1 ? 'HK1' : 'HK2';
      const weekIndexInHK = isHK1 ? i : i - s1Weeks;
      const baseDate = isHK1 ? s1Start : s2Start;
      
      const weekStart = new Date(baseDate);
      weekStart.setDate(weekStart.getDate() + (weekIndexInHK * 7));
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 5);
      
      const label = `Tuần ${i + 1} - ${hk} (${format(weekStart, 'dd/MM/yyyy')} - ${format(weekEnd, 'dd/MM/yyyy')})`;
      return { value: (i + 1).toString(), label };
    });
  }, [settings]);

  // Handle openRecordId from navigation (loads all attendance once if notification points to an older date)
  useEffect(() => {
    const targetId = location.state?.openRecordId;
    if (!targetId || loading) return;
    const recordToOpen = attendanceData.find(item => item.id === targetId);
    if (recordToOpen) {
      handleOpenDetail(recordToOpen);
      navigate(location.pathname, { replace: true, state: {} });
    } else if (!rangeCacheRef.current.allLoaded && triedFallbackOpenIdRef.current !== targetId) {
      triedFallbackOpenIdRef.current = targetId;
      loadRangeBoarding({ key: 'all', startDate: null, endDate: null, isAll: true }, allStudents, true);
    }
  }, [location.state?.openRecordId, attendanceData, loading, allStudents, loadRangeBoarding, navigate, location.pathname]);

  // Generate virtual records for "Chưa điểm danh" if filtering by day
  const fullDataForDay = useMemo(() => {
    if (timeFilterType !== 'day') return attendanceData;

    const markedIds = new Set();
    const records = [];
    
    attendanceData.forEach(item => {
      records.push(item);
      if (item.date === timeValueDay && item.session === 'Sáng') {
         markedIds.add(item.studentId);
      }
    });

    allStudents.forEach(student => {
      if (!isStudentDroppedOut(student) && !markedIds.has(student.id)) {
        records.push({
          id: `missing_${student.id}`,
          date: timeValueDay,
          session: 'Sáng',
          className: student.tenlop || '',
          studentId: student.id,
          mahs: student.mahs || '',
          hoten: student.hoten || '',
          khoi: student.khoi || '',
          bantru: student.bantru || false,
          status: 'unmarked',
          reason: null,
          proofImage: null,
          createdBy: '',
          updatedBy: null,
          updatedAt: null
        });
      }
    });

    return records;
  }, [attendanceData, allStudents, timeFilterType, timeValueDay]);

  // Filtering Logic
  const filteredData = useMemo(() => {
    if (!settings) return [];
    
    const s1Start = parse(settings.semester1StartDate || '2026-09-07', 'yyyy-MM-dd', new Date());
    const s2Start = parse(settings.semester2StartDate || '2027-01-18', 'yyyy-MM-dd', new Date());
    const s1Weeks = settings.semester1Weeks || 18;

    return fullDataForDay.filter(v => {
      if (!v.date) return false;
      const vDate = parse(v.date, 'yyyy-MM-dd', new Date());

      let weekNum = 0;
      if (vDate >= s2Start) {
        const diffTime = vDate.getTime() - s2Start.getTime();
        const diffWeeks = Math.floor(diffTime / (7 * 24 * 60 * 60 * 1000));
        weekNum = diffWeeks + 1 + s1Weeks;
      } else {
        const diffTime = vDate.getTime() - s1Start.getTime();
        const diffWeeks = Math.floor(diffTime / (7 * 24 * 60 * 60 * 1000));
        weekNum = diffWeeks + 1;
      }

      // Time Filter
      if (timeFilterType === 'day') {
        if (v.date !== timeValueDay) return false;
      } else if (timeFilterType === 'week') {
        if (weekNum.toString() !== timeValueWeek) return false;
      } else if (timeFilterType === 'month') {
        if (format(vDate, 'yyyy-MM') !== timeValueMonth) return false;
      } else if (timeFilterType === 'semester') {
        if (timeValueSemester === '1' && (weekNum < 1 || weekNum > s1Weeks)) return false;
        if (timeValueSemester === '2' && weekNum <= s1Weeks) return false;
      }

      // Security filter for teachers
      if (isGiaovienOnly) {
        if (v.className !== teacherClass) return false;
      } else {
        // Target Filter for non-teachers
        if (targetFilterType === 'grade') {
          if (targetValueGrade && v.khoi !== targetValueGrade && !v.className?.startsWith(targetValueGrade)) return false;
        } else if (targetFilterType === 'class') {
          if (targetValueClass && v.className !== targetValueClass) return false;
        }
      }
      
      // Student Text Search (applies to both)
      if (targetValueStudentId) {
        const searchStr = targetValueStudentId.toLowerCase();
        const matchId = (v.mahs || '').toLowerCase().includes(searchStr);
        const matchName = (v.hoten || '').toLowerCase().includes(searchStr);
        if (!matchId && !matchName) return false;
      }

      // Status Filter
      if (statusFilter === 'absent') {
        if (!v.status.startsWith('absent')) return false;
      } else if (statusFilter !== 'all' && v.status !== statusFilter) {
        return false;
      }

      // Session Filter
      if (sessionFilter !== 'all' && v.session !== sessionFilter) {
        return false;
      }

      // Boarding Filter
      if (boardingFilter === 'yes' && !v.bantru) return false;
      if (boardingFilter === 'no' && v.bantru) return false;

      return true;
    });
  }, [fullDataForDay, settings, timeFilterType, timeValueDay, timeValueWeek, timeValueMonth, timeValueSemester, targetFilterType, targetValueGrade, targetValueClass, targetValueStudentId, statusFilter, sessionFilter, boardingFilter]);

  const formatDateToVN = (dateStr) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  };

  const formatMonthToVN = (monthStr) => {
    if (!monthStr) return '';
    const parts = monthStr.split('-');
    if (parts.length !== 2) return monthStr;
    const [year, month] = parts;
    return `Tháng ${month}/${year}`;
  };

  const formatTimestamp = (ts) => {
    if (!ts) return '';
    let date;
    if (ts.toDate) date = ts.toDate();
    else if (ts.seconds) date = new Date(ts.seconds * 1000);
    else date = new Date(ts);
    return format(date, 'HH:mm dd/MM/yyyy');
  };

  const handleOpenDetail = (record) => {
    if (record?.isDroppedOut) return;
    setSelectedRecord(record);
    setFormError('');
    setAdminTargetStatus(record.status || 'absent_p');
    if (record.status === 'absent_kp') {
      setProofImage(record.pendingRequest?.proofImage || record.proofImage || '');
      setUpdateReason(record.pendingRequest?.requestedReason || 'Việc riêng');
    } else if (record.status === 'absent_p') {
      if (record.pendingRequest?.status === 'pending') {
        setProofImage(record.pendingRequest?.proofImage || '');
        setUpdateReason(record.pendingRequest?.requestedReason || 'Bệnh có GXN');
      } else if (isGiamthi && !isAdminOrVip) {
        setProofImage('');
        setUpdateReason('Bệnh có GXN');
      } else {
        setProofImage(record.proofImage || '');
        const normalizedReason = record.reason === 'Bệnh' ? 'Bệnh có GXN' : (record.reason || 'Việc riêng');
        setUpdateReason(normalizedReason);
      }
    } else {
      setProofImage(record.proofImage || '');
      setUpdateReason('Việc riêng');
    }
    setIsModalOpen(true);
  };

  const handleCloseDetail = () => {
    setIsModalOpen(false);
    setSelectedRecord(null);
    setProofImage('');
    setFormError('');
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        setProofImage(dataUrl);
        setFormError('');
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleUpdateStatus = async () => {
    if (!selectedRecord) return;
    setFormError('');
    const updaterName = user?.fullName || user?.username || (isGiamthi ? 'Giám thị' : 'Giáo viên');
    const roleLabel = isAdminOrVip ? 'Admin' : (isGiamthi ? 'Giám thị' : 'Giáo viên');

    if (selectedRecord.status === 'absent_kp') {
      if (!isAdminOrVip) {
        if (!proofImage) {
          const msg = 'Từ chối duyệt phép: Tài khoản giáo viên và giám thị bắt buộc phải upload ảnh minh chứng (chụp ảnh hoặc tải ảnh lên) trước khi gửi duyệt phép.';
          setFormError(msg);
          return;
        }

        setIsUpdating(true);
        const result = await submitAttendancePendingRequest({
          date: selectedRecord.date,
          session: selectedRecord.session,
          className: selectedRecord.className,
          studentId: selectedRecord.studentId,
          requestType: 'kp_to_p',
          currentStatus: 'absent_kp',
          currentReason: null,
          requestedStatus: 'absent_p',
          requestedReason: updateReason,
          proofImage,
          requestedBy: updaterName,
          requestedById: user?.id || '',
          requestedByRole: roleLabel
        });
        setIsUpdating(false);

        if (result.success) {
          await createNotification(
            `${roleLabel} ${updaterName} gửi minh chứng đề nghị duyệt phép (Không phép → Có phép) cho HS ${selectedRecord.hoten} lớp ${selectedRecord.className}. Lý do: ${updateReason}`,
            ['admin', 'vip-admin'],
            [],
            {
              type: 'attendance_pending_approval',
              requestType: 'kp_to_p',
              recordId: selectedRecord.id,
              studentId: selectedRecord.studentId,
              studentName: selectedRecord.hoten,
              className: selectedRecord.className,
              currentStatus: 'absent_kp',
              requestedStatus: 'absent_p',
              requestedReason: updateReason,
              status: 'absent_p',
              reason: updateReason,
              date: selectedRecord.date,
              session: selectedRecord.session,
              proofImage,
              updatedBy: updaterName,
              requestedByRole: roleLabel
            }
          );
          await refreshBoardingData();
          handleCloseDetail();
        } else {
          alert('Gửi yêu cầu thất bại: ' + result.error);
        }
        return;
      }

      setIsUpdating(true);
      const result = await updateAttendanceStudent(
        selectedRecord.date,
        selectedRecord.session,
        selectedRecord.className,
        selectedRecord.studentId,
        'absent_p',
        proofImage || selectedRecord.proofImage || null,
        updaterName,
        updateReason
      );
      setIsUpdating(false);
      if (result.success) {
        createNotification(
          `Admin ${updaterName} đã duyệt phép (Không phép → Có phép) cho học sinh ${selectedRecord.hoten} lớp ${selectedRecord.className}. Lý do: ${updateReason}`,
          [],
          [selectedRecord.className],
          {
            type: 'attendance_approval',
            recordId: selectedRecord.id,
            studentName: selectedRecord.hoten,
            className: selectedRecord.className,
            status: 'absent_p',
            reason: updateReason,
            date: selectedRecord.date,
            session: selectedRecord.session,
            proofImage: proofImage || selectedRecord.proofImage,
            updatedBy: updaterName
          }
        );
        await refreshBoardingData();
        handleCloseDetail();
      } else {
        alert("Cập nhật thất bại: " + result.error);
      }
      return;
    }

    if (selectedRecord.status === 'absent_p') {
      if (isGiamthi && !isAdminOrVip) {
        if (!proofImage) {
          const msg = 'Từ chối chuyển trạng thái: Giám thị bắt buộc phải upload ảnh minh chứng (chụp ảnh hoặc tải ảnh lên) khi đề nghị chuyển sang lý do bệnh.';
          setFormError(msg);
          return;
        }

        setIsUpdating(true);
        const currentReason = selectedRecord.reason || 'Việc riêng';
        const result = await submitAttendancePendingRequest({
          date: selectedRecord.date,
          session: selectedRecord.session,
          className: selectedRecord.className,
          studentId: selectedRecord.studentId,
          requestType: 'reason_to_sick',
          currentStatus: 'absent_p',
          currentReason,
          requestedStatus: 'absent_p',
          requestedReason: updateReason,
          proofImage,
          requestedBy: updaterName,
          requestedById: user?.id || '',
          requestedByRole: roleLabel
        });
        setIsUpdating(false);

        if (result.success) {
          await createNotification(
            `Giám thị ${updaterName} gửi minh chứng đề nghị chuyển lý do nghỉ (${currentReason} → ${updateReason}) cho HS ${selectedRecord.hoten} lớp ${selectedRecord.className}`,
            ['admin', 'vip-admin'],
            [],
            {
              type: 'attendance_pending_approval',
              requestType: 'reason_to_sick',
              recordId: selectedRecord.id,
              studentId: selectedRecord.studentId,
              studentName: selectedRecord.hoten,
              className: selectedRecord.className,
              currentStatus: 'absent_p',
              currentReason,
              requestedStatus: 'absent_p',
              requestedReason: updateReason,
              status: 'absent_p',
              reason: updateReason,
              date: selectedRecord.date,
              session: selectedRecord.session,
              proofImage,
              updatedBy: updaterName,
              requestedByRole: roleLabel
            }
          );
          await refreshBoardingData();
          handleCloseDetail();
        } else {
          alert('Gửi yêu cầu thất bại: ' + result.error);
        }
        return;
      }

      if (isAdminOrVip) {
        setIsUpdating(true);
        const targetStatus = adminTargetStatus === 'absent_kp' ? 'absent_kp' : 'absent_p';
        const result = await updateAttendanceStudent(
          selectedRecord.date,
          selectedRecord.session,
          selectedRecord.className,
          selectedRecord.studentId,
          targetStatus,
          targetStatus === 'absent_p' ? (proofImage || null) : null,
          updaterName,
          targetStatus === 'absent_p' ? updateReason : null
        );
        setIsUpdating(false);
        if (result.success) {
          createNotification(
            targetStatus === 'absent_kp'
              ? `Admin ${updaterName} đã chuyển trạng thái chuyên cần của học sinh ${selectedRecord.hoten} lớp ${selectedRecord.className} từ Vắng có phép sang Vắng không phép.`
              : `Admin ${updaterName} đã cập nhật lý do vắng có phép cho học sinh ${selectedRecord.hoten} lớp ${selectedRecord.className} thành: ${updateReason}`,
            [],
            [selectedRecord.className],
            {
              type: 'attendance_approval',
              recordId: selectedRecord.id,
              studentName: selectedRecord.hoten,
              className: selectedRecord.className,
              status: targetStatus,
              reason: targetStatus === 'absent_p' ? updateReason : null,
              date: selectedRecord.date,
              session: selectedRecord.session,
              proofImage: targetStatus === 'absent_p' ? (proofImage || selectedRecord.proofImage) : null,
              updatedBy: updaterName
            }
          );
          await refreshBoardingData();
          handleCloseDetail();
        } else {
          alert('Cập nhật thất bại: ' + result.error);
        }
      }
    }
  };

  const handleApprovePending = async () => {
    if (!selectedRecord || !selectedRecord.pendingRequest || !isAdminOrVip) return;
    setIsUpdating(true);
    const adminName = user?.fullName || user?.username || 'Admin';
    const req = selectedRecord.pendingRequest;
    const finalReason = updateReason || req.requestedReason || 'Việc riêng';
    const finalProof = proofImage || req.proofImage || selectedRecord.proofImage || null;

    const result = await approveAttendancePendingRequest({
      date: selectedRecord.date,
      session: selectedRecord.session,
      className: selectedRecord.className,
      studentId: selectedRecord.studentId,
      approvedStatus: req.requestedStatus || 'absent_p',
      approvedReason: finalReason,
      proofImage: finalProof,
      approvedBy: adminName
    });
    setIsUpdating(false);

    if (result.success) {
      const actionDesc = req.requestType === 'reason_to_sick'
        ? `chuyển lý do vắng (${req.currentReason || 'Việc riêng'} → ${finalReason})`
        : `duyệt phép (Không phép → Có phép - ${finalReason})`;

      await createNotification(
        `Admin ${adminName} đã đồng ý ${actionDesc} cho học sinh ${selectedRecord.hoten} lớp ${selectedRecord.className}`,
        [],
        [selectedRecord.className],
        {
          type: 'attendance_review_result',
          reviewOutcome: 'approved',
          recordId: selectedRecord.id,
          studentName: selectedRecord.hoten,
          className: selectedRecord.className,
          status: 'absent_p',
          reason: finalReason,
          date: selectedRecord.date,
          session: selectedRecord.session,
          proofImage: finalProof,
          updatedBy: adminName
        }
      );
      await refreshBoardingData();
      handleCloseDetail();
    } else {
      alert('Phê duyệt thất bại: ' + result.error);
    }
  };

  const handleRejectPending = async () => {
    if (!selectedRecord || !selectedRecord.pendingRequest || !isAdminOrVip) return;
    const reasonInput = window.prompt('Nhập lý do từ chối minh chứng (có thể để trống):', 'Minh chứng chưa phù hợp / chưa rõ ràng');
    if (reasonInput === null) return;

    setIsUpdating(true);
    const adminName = user?.fullName || user?.username || 'Admin';
    const req = selectedRecord.pendingRequest;
    const finalRejectReason = reasonInput.trim() || 'Minh chứng chưa phù hợp';

    const result = await rejectAttendancePendingRequest({
      date: selectedRecord.date,
      session: selectedRecord.session,
      className: selectedRecord.className,
      studentId: selectedRecord.studentId,
      rejectedBy: adminName,
      rejectReason: finalRejectReason
    });
    setIsUpdating(false);

    if (result.success) {
      await createNotification(
        `Admin ${adminName} đã từ chối yêu cầu duyệt phép của học sinh ${selectedRecord.hoten} lớp ${selectedRecord.className}. Lý do: ${finalRejectReason}`,
        [],
        [selectedRecord.className],
        {
          type: 'attendance_review_result',
          reviewOutcome: 'rejected',
          recordId: selectedRecord.id,
          studentName: selectedRecord.hoten,
          className: selectedRecord.className,
          status: selectedRecord.status,
          reason: finalRejectReason,
          date: selectedRecord.date,
          session: selectedRecord.session,
          proofImage: req.proofImage || null,
          updatedBy: adminName
        }
      );
      await refreshBoardingData();
      handleCloseDetail();
    } else {
      alert('Thao tác thất bại: ' + result.error);
    }
  };

  const exportPDF = async () => {
    if (filteredData.length === 0) {
      alert("Không có dữ liệu để xuất!");
      return;
    }

    const fetchFont = async (url) => {
      const response = await fetch(url);
      const buffer = await response.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    };

    const regularBase64 = await fetchFont('/fonts/Tinos-Regular.ttf');
    const boldBase64 = await fetchFont('/fonts/Tinos-Bold.ttf');

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    
    doc.addFileToVFS('Tinos-Regular.ttf', regularBase64);
    doc.addFont('Tinos-Regular.ttf', 'Tinos', 'normal');
    doc.addFileToVFS('Tinos-Bold.ttf', boldBase64);
    doc.addFont('Tinos-Bold.ttf', 'Tinos', 'bold');

    doc.setFont('Tinos', 'bold');
    doc.setFontSize(13);
    
    doc.text("ỦY BAN NHÂN DÂN PHƯỜNG MINH PHỤNG", 14, 15);
    doc.text("TRƯỜNG THCS LÊ ANH XUÂN", 14, 21);
    
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.text("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", pageWidth - 14, 15, { align: 'right' });
    doc.text("Độc lập - Tự do - Hạnh phúc", pageWidth - 14, 21, { align: 'right' });

    doc.setFontSize(16);
    doc.text("DANH SÁCH THEO DÕI TÌNH HÌNH BÁN TRÚ CỦA HỌC SINH", pageWidth / 2, 35, { align: 'center' });

    const tableColumn = ["STT", "Họ tên", "Lớp", "Ngày", "Trạng thái", "Ghi chú"];
    const tableRows = filteredData.map((v, index) => {
      let statusStr = 'Chưa điểm danh';
      let reasonStr = '';
      if (v.status === 'present') { statusStr = 'Có mặt'; }
      else if (v.status === 'absent_p') { statusStr = 'Vắng'; reasonStr = 'Có phép (P)'; }
      else if (v.status === 'absent_kp') { statusStr = 'Vắng'; reasonStr = 'Không phép (KP)'; }

      return [
        index + 1,
        v.hoten || '',
        v.className || '',
        v.date ? format(parseISO(v.date), 'dd/MM/yyyy') : '',
        statusStr,
        reasonStr
      ];
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 45,
      styles: { font: 'Tinos', fontSize: 13, lineWidth: 0.1, lineColor: [0, 0, 0] },
      headStyles: { font: 'Tinos', fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0, 0, 0] },
      columnStyles: {
        5: { cellWidth: 70 }
      }
    });

    doc.save(`TheoDoiBanTru_${format(new Date(), 'ddMMyyyy')}.pdf`);
  };
  const exportExcel = async () => {
    if (filteredData.length === 0) {
      alert("Không có dữ liệu để xuất!");
      return;
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('TheoDoiBanTru');

    worksheet.pageSetup.orientation = 'landscape';
    worksheet.pageSetup.paperSize = 9; // A4

    worksheet.columns = [
      { width: 10 }, // A: STT
      { width: 30 }, // B: Họ tên
      { width: 15 }, // C: Lớp
      { width: 15 }, // D: Ngày
      { width: 20 }, // E: Trạng thái
      { width: 20 }, // F: Lý do vắng
      { width: 30 }  // G: Ghi chú
    ];

    // Row 1
    worksheet.mergeCells('A1:C1');
    const cellA1 = worksheet.getCell('A1');
    cellA1.value = "ỦY BAN NHÂN DÂN PHƯỜNG MINH PHỤNG";
    cellA1.font = { name: 'Times New Roman', size: 13, bold: false };
    cellA1.alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.mergeCells('D1:G1');
    const cellE1 = worksheet.getCell('D1');
    cellE1.value = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
    cellE1.font = { name: 'Times New Roman', size: 13, bold: true };
    cellE1.alignment = { horizontal: 'center', vertical: 'middle' };

    // Row 2
    worksheet.mergeCells('A2:C2');
    const cellA2 = worksheet.getCell('A2');
    cellA2.value = "TRƯỜNG THCS LÊ ANH XUÂN";
    cellA2.font = { name: 'Times New Roman', size: 13, bold: true, underline: true };
    cellA2.alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.mergeCells('D2:G2');
    const cellE2 = worksheet.getCell('D2');
    cellE2.value = "Độc lập - Tự do - Hạnh phúc";
    cellE2.font = { name: 'Times New Roman', size: 14, bold: true, underline: true };
    cellE2.alignment = { horizontal: 'center', vertical: 'middle' };

    // Row 4: Title
    worksheet.mergeCells('A4:G4');
    const cellA4 = worksheet.getCell('A4');
    cellA4.value = "DANH SÁCH THEO DÕI TÌNH HÌNH BÁN TRÚ CỦA HỌC SINH";
    cellA4.font = { name: 'Times New Roman', size: 16, bold: true };
    cellA4.alignment = { horizontal: 'center', vertical: 'middle' };

    // Row 6: Headers
    const headers = ["STT", "Họ tên", "Lớp", "Ngày", "Trạng thái", "Lý do vắng", "Ghi chú"];
    const headerRow = worksheet.getRow(6);
    headerRow.values = headers;
    headerRow.font = { name: 'Times New Roman', size: 13, bold: true };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    headers.forEach((_, index) => {
      const cell = headerRow.getCell(index + 1);
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });

    // Row 7+: Data
    filteredData.forEach((v, index) => {
      let statusStr = 'Chưa điểm danh';
      let reasonTypeStr = '';
      if (v.status === 'present') { statusStr = 'Có mặt'; }
      else if (v.status === 'absent_p') { statusStr = 'Vắng'; reasonTypeStr = 'Có phép (P)'; }
      else if (v.status === 'absent_kp') { statusStr = 'Vắng'; reasonTypeStr = 'Không phép (KP)'; }

      const rowData = [
        index + 1,
        v.hoten || '',
        v.className || '',
        v.date ? format(parseISO(v.date), 'dd/MM/yyyy') : '',
        statusStr,
        v.status === 'absent_p' ? (v.reason || 'Việc riêng') : reasonTypeStr,
        '' // Ghi chú
      ];
      const row = worksheet.addRow(rowData);
      row.font = { name: 'Times New Roman', size: 13 };
      
      row.eachCell((cell, colNumber) => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
        if (colNumber === 7) {
          cell.alignment = { vertical: 'middle', wrapText: true };
        } else {
          cell.alignment = { vertical: 'middle' };
        }
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `TheoDoiBanTru_${format(new Date(), 'ddMMyyyy')}.xlsx`);
  };

  const markedBoardingCount = useMemo(() => {
    const markedIds = new Set();
    attendanceData.forEach(item => {
      if (item.date === timeValueDay && item.session === 'Sáng' && item.bantru) {
        markedIds.add(item.studentId);
      }
    });
    return markedIds.size;
  }, [attendanceData, timeValueDay]);

  const showMissingWarning = timeFilterType === 'day' && markedBoardingCount < totalBoardingCount;

  return (
    <>
      <Header title="Theo dõi bán trú" />
      <div className="search-content">
        {showMissingWarning && (
          <div style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '12px 16px', borderRadius: '6px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '500', border: '1px solid #fca5a5' }}>
            <AlertTriangle size={20} />
            <span>Chưa điểm danh đầy đủ học sinh bán trú (đã điểm danh {markedBoardingCount}/{totalBoardingCount})</span>
          </div>
        )}
        <Card className="filter-card">
          <CardBody>
            <div className="filter-grid">
              
              {/* Filter 1: Thời gian */}
              <div className="filter-group">
                <label className="text-sm font-semibold mb-1 block">Thời gian</label>
                <div className="flex-row gap-2">
                  <Select 
                    value={timeFilterType} 
                    onChange={e => setTimeFilterType(e.target.value)}
                    options={[
                      {value: 'all', label: 'Tất cả'},
                      {value: 'day', label: 'Theo ngày'},
                      {value: 'week', label: 'Theo tuần'},
                      {value: 'month', label: 'Theo tháng'},
                      {value: 'semester', label: 'Theo học kỳ'}
                    ]}
                  />
                  {timeFilterType === 'day' && (
                    <DayPicker 
                      value={timeValueDay} 
                      onChange={val => setTimeValueDay(val)}
                    />
                  )}
                  {timeFilterType === 'week' && <Select value={timeValueWeek} onChange={e => setTimeValueWeek(e.target.value)} options={weekOptions} style={{ maxWidth: '100%', flex: 1 }} />}
                  {timeFilterType === 'month' && (
                    <MonthPicker 
                      value={timeValueMonth} 
                      onChange={val => setTimeValueMonth(val)}
                    />
                  )}
                  {timeFilterType === 'semester' && (
                    <Select value={timeValueSemester} onChange={e => setTimeValueSemester(e.target.value)} options={[{value: '1', label: 'Học kỳ 1'}, {value: '2', label: 'Học kỳ 2'}]} />
                  )}
                </div>
              </div>

              {/* Filter 2: Đối tượng */}
              <div className="filter-group">
                <label className="text-sm font-semibold mb-1 block">
                  {isGiaovienOnly ? "Tìm kiếm học sinh" : "Đối tượng"}
                </label>
                <div className="flex-row gap-2">
                  {isGiaovienOnly ? (
                    <Select 
                      value={targetValueStudentId}
                      onChange={e => setTargetValueStudentId(e.target.value)}
                      options={[
                        {value: '', label: 'Tất cả học sinh trong lớp'},
                        ...teacherStudents.map(s => ({value: s.mahs, label: `${s.mahs} - ${s.hoten}`}))
                      ]}
                      style={{marginBottom: 0, flex: 1}} 
                    />
                  ) : (
                    <>
                      <Select 
                        value={targetFilterType} 
                        onChange={e => {
                          setTargetFilterType(e.target.value);
                          setTargetValueGrade(''); setTargetValueClass(''); setTargetValueStudentId('');
                        }}
                        options={[
                          {value: 'all', label: 'Tất cả HS'},
                          {value: 'grade', label: 'Theo Khối'},
                          {value: 'class', label: 'Theo Lớp'},
                          {value: 'student_id', label: 'Mã / Tên HS'}
                        ]}
                      />
                      {targetFilterType === 'grade' && <Select value={targetValueGrade} onChange={e => setTargetValueGrade(e.target.value)} options={[{value: '', label: 'Chọn khối'}, ...gradeOptions]} />}
                      {targetFilterType === 'class' && <Select value={targetValueClass} onChange={e => setTargetValueClass(e.target.value)} options={[{value: '', label: 'Chọn lớp'}, ...classOptions]} />}
                      {targetFilterType === 'student_id' && <Input placeholder="Nhập mã hoặc tên HS..." value={targetValueStudentId} onChange={e => setTargetValueStudentId(e.target.value)} style={{marginBottom: 0}} />}
                    </>
                  )}
                </div>
              </div>

              {/* Filter 3: Bán trú */}
              <div className="filter-group">
                <label className="text-sm font-semibold mb-1 block">Bán trú</label>
                <Select 
                  value={boardingFilter} 
                  onChange={e => setBoardingFilter(e.target.value)}
                  options={[
                    {value: 'all', label: 'Tất cả'},
                    {value: 'yes', label: 'Bán trú'},
                    {value: 'no', label: 'Không bán trú'}
                  ]}
                />
              </div>

              {/* Filter 4: Trạng thái */}
              <div className="filter-group">
                <label className="text-sm font-semibold mb-1 block">Trạng thái</label>
                <Select 
                  value={statusFilter} 
                  onChange={e => setStatusFilter(e.target.value)}
                  options={[
                    {value: 'all', label: 'Tất cả trạng thái'},
                    {value: 'absent', label: 'Vắng mặt (P và KP)'},
                    {value: 'absent_kp', label: 'Vắng không phép'},
                    {value: 'absent_p', label: 'Vắng có phép'},
                    {value: 'present', label: 'Có mặt'},
                    {value: 'unmarked', label: 'Chưa điểm danh'}
                  ]}
                  style={{ minWidth: '150px' }}
                />
              </div>



            </div>
          </CardBody>
        </Card>

        <div className="export-actions flex-between mt-3 mb-3">
          <span className="text-muted text-sm font-semibold">Tìm thấy {filteredData.length} kết quả</span>
          <div className="flex-row gap-2">
            <Button variant="secondary" size="sm" onClick={exportPDF}><FileText size={15} /> Xuất PDF</Button>
            <Button variant="secondary" size="sm" onClick={exportExcel}><Download size={15} /> Xuất Excel</Button>
          </div>
        </div>

        <div className="attendance-table-container">
          {loading || loadingRange ? (
            <p className="text-center text-muted mt-4 w-full py-8">Đang tải dữ liệu...</p>
          ) : filteredData.length === 0 ? (
            <p className="text-center text-muted mt-4 w-full py-8">Không có dữ liệu chuyên cần phù hợp</p>
          ) : (
            <div className="table-responsive">
              <table className="modern-table">
                <thead>
                  <tr>
                    <th>Họ tên</th>
                    <th>Lớp</th>
                    <th>Thời gian</th>
                    <th>Trạng thái</th>
                    <th>Phép</th>
                    <th style={{ width: '80px', textAlign: 'center' }}>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredData.map((v) => (
                    <tr key={v.id} style={v.isDroppedOut ? { opacity: 0.65 } : undefined}>
                      <td className="font-semibold text-dark">
                        <span style={v.isDroppedOut ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>
                          {v.hoten}
                        </span>
                        {v.isDroppedOut && (
                          <span style={{ display: 'inline-block', marginLeft: '6px', fontSize: '0.68rem', padding: '1px 6px', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', fontWeight: 600 }}>
                            Nghỉ bỏ học
                          </span>
                        )}
                      </td>
                      <td><span className="class-badge-modern table-badge">{v.className}</span></td>
                      <td>
                        <div className="flex flex-col text-xs gap-1">
                          <span className="font-medium whitespace-nowrap">{v.date ? format(parseISO(v.date), 'dd/MM/yyyy') : ''}</span>
                          <span className="badge badge-secondary" style={{ width: 'fit-content', padding: '2px 4px', fontSize: '0.65rem' }}>{v.session}</span>
                        </div>
                      </td>
                      <td>
                        {v.status === 'unmarked' ? (
                          <span className="attendance-status-label inline-flex" style={{ color: '#9ca3af' }}>
                            <AlertTriangle size={14} className="mr-1" /> Chưa điểm danh
                          </span>
                        ) : v.status.startsWith('absent') ? (
                          <span className="attendance-status-label absent inline-flex">
                            <XCircle size={14} className="mr-1" /> Vắng mặt
                          </span>
                        ) : (
                          <span className="attendance-status-label inline-flex" style={{ color: '#10b981' }}>
                            <CheckCircle size={14} className="mr-1" /> Có mặt
                          </span>
                        )}
                      </td>
                      <td className="font-medium">
                        {v.status === 'absent_p' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ color: '#3b82f6' }}>Có phép (P)</span>
                            {v.reason && (
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{v.reason}</span>
                            )}
                            {v.pendingRequest?.status === 'pending' && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.15)', color: '#d97706', fontWeight: 600 }}>
                                <Clock size={11} /> Chờ duyệt đổi ({v.pendingRequest.requestedReason})
                              </span>
                            )}
                          </div>
                        )}
                        {v.status === 'absent_kp' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ color: '#ef4444' }}>Không phép (KP)</span>
                            {v.pendingRequest?.status === 'pending' && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.15)', color: '#d97706', fontWeight: 600 }}>
                                <Clock size={11} /> Chờ Admin duyệt phép
                              </span>
                            )}
                            {v.pendingRequest?.status === 'rejected' && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', width: 'fit-content', fontSize: '0.7rem', padding: '1px 6px', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', fontWeight: 600 }}>
                                Từ chối duyệt phép
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {!v.isDroppedOut && (
                        <button 
                          className="action-btn view-btn mx-auto" 
                          onClick={() => handleOpenDetail(v)}
                          style={{
                            background: 'rgba(99, 102, 241, 0.1)',
                            color: 'var(--primary-color)',
                            border: 'none',
                            padding: '6px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Eye size={18} />
                        </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isModalOpen && selectedRecord && (() => {
        const pendingReq = selectedRecord.pendingRequest;
        const isPendingApproval = pendingReq?.status === 'pending';
        const isRejectedApproval = pendingReq?.status === 'rejected';
        const canActOnKp = isAdminOrVip || isGiamthi || (isGiaovienOnly && teacherClass === selectedRecord.className);
        const canGiamthiConvertReason = isGiamthi && !isAdminOrVip && selectedRecord.status === 'absent_p' && (selectedRecord.reason || 'Việc riêng') === 'Việc riêng';
        const canAdminEditP = isAdminOrVip && selectedRecord.status === 'absent_p' && !isPendingApproval;

        return createPortal(
        <div className="modal-overlay" onClick={handleCloseDetail}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>Chi tiết chuyên cần</h3>
              <button className="close-btn" onClick={handleCloseDetail}><X size={20} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid" style={{ gridTemplateColumns: '1fr', gap: '12px' }}>
                <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                  <span className="text-muted">Học sinh:</span>
                  <span className="font-semibold">{selectedRecord.hoten} (#{selectedRecord.mahs})</span>
                </div>
                <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                  <span className="text-muted">Lớp:</span>
                  <span className="font-semibold">{selectedRecord.className}</span>
                </div>
                <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                  <span className="text-muted">Ngày:</span>
                  <span className="font-semibold">{selectedRecord.date ? format(parseISO(selectedRecord.date), 'dd/MM/yyyy') : ''}</span>
                </div>
                <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                  <span className="text-muted">Trạng thái:</span>
                  <span className="font-semibold" style={{ color: selectedRecord.status === 'present' ? '#10b981' : (selectedRecord.status === 'unmarked' ? '#9ca3af' : (selectedRecord.status === 'absent_p' ? '#3b82f6' : '#ef4444')) }}>
                    {selectedRecord.status === 'present' ? 'Có mặt' : (selectedRecord.status === 'unmarked' ? 'Chưa điểm danh' : (selectedRecord.status === 'absent_p' ? 'Vắng có phép' : 'Vắng không phép'))}
                  </span>
                </div>
                {selectedRecord.status === 'absent_p' && (
                  <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                    <span className="text-muted">Lý do nghỉ:</span>
                    <span className="font-medium text-dark">{selectedRecord.reason || 'Việc riêng'}</span>
                  </div>
                )}
                <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                  <span className="text-muted">Ghi nhận bởi:</span>
                  <span className="font-medium text-dark">{selectedRecord.createdBy || 'Hệ thống'}</span>
                </div>
                {selectedRecord.updatedAt && (
                  <div className="info-row" style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
                    <span className="text-muted">Cập nhật lúc:</span>
                    <span className="font-medium text-dark">
                      {formatTimestamp(selectedRecord.updatedAt)} 
                      {selectedRecord.updatedBy && ` (bởi ${selectedRecord.updatedBy})`}
                    </span>
                  </div>
                )}

                {selectedRecord.proofImage && (
                  <div className="upload-proof-section mt-3 text-center">
                    <p className="text-sm font-semibold mb-2">Minh chứng:</p>
                    <div className="image-preview">
                      <ProofImagePreview url={selectedRecord.proofImage} localPreview={null} labelText="Mở file minh chứng" />
                    </div>
                  </div>
                )}

                {isPendingApproval && (
                  <div className="upload-proof-section mt-3 p-4 rounded" style={{ backgroundColor: 'rgba(245, 158, 11, 0.08)', border: '1px solid #f59e0b' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b45309', fontWeight: 700, marginBottom: '8px', fontSize: '0.92rem' }}>
                      <Clock size={16} /> Yêu cầu chờ Admin / VIP-Admin xem xét duyệt
                    </div>
                    <div className="text-sm text-dark" style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '10px' }}>
                      <div><strong>Người đề nghị:</strong> {pendingReq.requestedBy} ({pendingReq.requestedByRole || 'Cán bộ'})</div>
                      <div>
                        <strong>Nội dung:</strong>{' '}
                        {pendingReq.requestType === 'reason_to_sick'
                          ? `Chuyển lý do: ${pendingReq.currentReason || 'Việc riêng'} → ${pendingReq.requestedReason}`
                          : `Chuyển phép: Vắng không phép → Vắng có phép (${pendingReq.requestedReason})`}
                      </div>
                      {pendingReq.requestedAt && (
                        <div className="text-xs text-muted">Thời gian gửi: {formatTimestamp(pendingReq.requestedAt)}</div>
                      )}
                    </div>

                    {pendingReq.proofImage && (
                      <div className="image-preview text-center mb-3">
                        <p className="text-xs font-semibold text-dark mb-1">Minh chứng đính kèm yêu cầu:</p>
                        <ProofImagePreview url={pendingReq.proofImage} localPreview={null} labelText="Mở file minh chứng" />
                      </div>
                    )}

                    {isAdminOrVip && (
                      <div className="flex-row justify-center items-center mt-3" style={{ borderTop: '1px solid rgba(245, 158, 11, 0.3)', paddingTop: '10px' }}>
                        <span className="text-sm mr-2 text-dark font-medium">Lý do khi duyệt:</span>
                        <select
                          className="input-select text-sm p-1"
                          style={{ width: 'auto', display: 'inline-block' }}
                          value={updateReason}
                          onChange={(e) => setUpdateReason(e.target.value)}
                        >
                          {ABSENCE_REASONS.map(r => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {isRejectedApproval && (
                  <div className="mt-3 p-3 rounded text-sm" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid #ef4444', color: '#b91c1c' }}>
                    <strong>Yêu cầu trước đó đã bị từ chối</strong> bởi {pendingReq.reviewedBy || 'Admin'}
                    {pendingReq.rejectReason ? `: "${pendingReq.rejectReason}"` : '.'} Vui lòng kiểm tra và upload minh chứng phù hợp nếu gửi lại.
                  </div>
                )}

                {selectedRecord.status === 'absent_kp' && canActOnKp && !(isAdminOrVip && isPendingApproval) && (
                  <div className="upload-proof-section mt-3 p-4 rounded" style={{ backgroundColor: 'rgba(239,68,68,0.05)', border: '1px dashed #ef4444' }}>
                    <p className="text-sm text-center mb-3 text-dark">
                      {isAdminOrVip
                        ? 'Học sinh đang vắng không phép. Admin có thể bổ sung đơn xin phép và chuyển trạng thái thành có phép.'
                        : 'Học sinh đang vắng không phép. Vui lòng upload minh chứng (bắt buộc) để gửi Admin / VIP-Admin xem xét duyệt phép.'}
                    </p>
                    
                    <div className="flex-row gap-2 justify-center mb-3">
                      <label className="btn btn-secondary btn-sm flex-center cursor-pointer" style={{ backgroundColor: 'white' }}>
                        <Camera size={16} className="mr-1" /> Chụp ảnh
                        <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleImageUpload} />
                      </label>
                      <label className="btn btn-secondary btn-sm flex-center cursor-pointer" style={{ backgroundColor: 'white' }}>
                        <Upload size={16} className="mr-1" /> Tải ảnh lên
                        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                      </label>
                    </div>

                    <div className="flex-row justify-center mb-3 items-center">
                      <span className="text-sm mr-2 text-dark font-medium">Lý do nghỉ:</span>
                      <select 
                        className="input-select text-sm p-1"
                        style={{ width: 'auto', display: 'inline-block' }}
                        value={updateReason}
                        onChange={(e) => setUpdateReason(e.target.value)}
                      >
                        {ABSENCE_REASONS.map(r => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </div>

                    {proofImage && proofImage !== selectedRecord.proofImage && proofImage !== pendingReq?.proofImage && (
                      <div className="image-preview mt-3 text-center">
                        <p className="text-xs text-muted mb-2">Minh chứng đã chọn:</p>
                        <ProofImagePreview url={proofImage} localPreview={null} labelText="Mở file minh chứng" />
                      </div>
                    )}

                    {formError && (
                      <div className="mt-3 p-2 rounded text-xs font-medium text-center" style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#dc2626' }}>
                        {formError}
                      </div>
                    )}
                  </div>
                )}

                {canGiamthiConvertReason && (
                  <div className="upload-proof-section mt-3 p-4 rounded" style={{ backgroundColor: 'rgba(59, 130, 246, 0.06)', border: '1px dashed #3b82f6' }}>
                    <p className="text-sm text-center mb-3 text-dark font-medium">
                      Đề nghị chuyển từ <strong>Việc riêng</strong> sang lý do <strong>Bệnh</strong> (bắt buộc upload minh chứng để Admin / VIP-Admin xét duyệt).
                    </p>

                    <div className="flex-row gap-2 justify-center mb-3">
                      <label className="btn btn-secondary btn-sm flex-center cursor-pointer" style={{ backgroundColor: 'white' }}>
                        <Camera size={16} className="mr-1" /> Chụp ảnh
                        <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleImageUpload} />
                      </label>
                      <label className="btn btn-secondary btn-sm flex-center cursor-pointer" style={{ backgroundColor: 'white' }}>
                        <Upload size={16} className="mr-1" /> Tải ảnh lên
                        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                      </label>
                    </div>

                    <div className="flex-row justify-center mb-3 items-center">
                      <span className="text-sm mr-2 text-dark font-medium">Lý do bệnh mới:</span>
                      <select
                        className="input-select text-sm p-1"
                        style={{ width: 'auto', display: 'inline-block' }}
                        value={updateReason}
                        onChange={(e) => setUpdateReason(e.target.value)}
                      >
                        {SICK_REASONS.map(r => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </div>

                    {proofImage && proofImage !== pendingReq?.proofImage && (
                      <div className="image-preview mt-3 text-center">
                        <p className="text-xs text-muted mb-2">Minh chứng đính kèm:</p>
                        <ProofImagePreview url={proofImage} localPreview={null} labelText="Mở file minh chứng" />
                      </div>
                    )}

                    {formError && (
                      <div className="mt-3 p-2 rounded text-xs font-medium text-center" style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#dc2626' }}>
                        {formError}
                      </div>
                    )}
                  </div>
                )}

                {canAdminEditP && (
                  <div className="upload-proof-section mt-3 p-4 rounded" style={{ backgroundColor: 'rgba(59, 130, 246, 0.06)', border: '1px dashed #3b82f6' }}>
                    <p className="text-sm text-center mb-3 text-dark font-medium">
                      Chuyển trạng thái / điều chỉnh lý do nghỉ (Admin / VIP-Admin thực hiện trực tiếp)
                    </p>

                    <div className="flex-row justify-center mb-3 items-center">
                      <span className="text-sm mr-2 text-dark font-medium">Trạng thái:</span>
                      <select
                        className="input-select text-sm p-1"
                        style={{ width: 'auto', display: 'inline-block' }}
                        value={adminTargetStatus}
                        onChange={(e) => setAdminTargetStatus(e.target.value)}
                      >
                        <option value="absent_p">Vắng có phép (P)</option>
                        <option value="absent_kp">Vắng không phép (KP)</option>
                      </select>
                    </div>

                    {adminTargetStatus === 'absent_p' ? (
                      <>
                        <div className="flex-row justify-center mb-3 items-center">
                          <span className="text-sm mr-2 text-dark font-medium">Lý do nghỉ:</span>
                          <select
                            className="input-select text-sm p-1"
                            style={{ width: 'auto', display: 'inline-block' }}
                            value={updateReason}
                            onChange={(e) => setUpdateReason(e.target.value)}
                          >
                            {ABSENCE_REASONS.map(r => (
                              <option key={r.value} value={r.value}>{r.label}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex-row gap-2 justify-center mb-2">
                          <label className="btn btn-secondary btn-sm flex-center cursor-pointer" style={{ backgroundColor: 'white' }}>
                            <Camera size={16} className="mr-1" /> Chụp ảnh minh chứng
                            <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handleImageUpload} />
                          </label>
                          <label className="btn btn-secondary btn-sm flex-center cursor-pointer" style={{ backgroundColor: 'white' }}>
                            <Upload size={16} className="mr-1" /> Tải ảnh lên
                            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                          </label>
                        </div>

                        {proofImage && proofImage !== selectedRecord.proofImage && (
                          <div className="image-preview mt-3 text-center">
                            <p className="text-xs text-muted mb-2">Minh chứng mới:</p>
                            <ProofImagePreview url={proofImage} localPreview={null} labelText="Mở file minh chứng" />
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-center text-danger font-medium m-0">
                        Học sinh sẽ được chuyển từ Vắng có phép sang Vắng không phép (xóa lý do & minh chứng phép).
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <Button variant="secondary" onClick={handleCloseDetail}>Đóng</Button>

              {isAdminOrVip && isPendingApproval && (
                <>
                  <Button variant="danger" onClick={handleRejectPending} disabled={isUpdating}>
                    Từ chối
                  </Button>
                  <Button variant="primary" onClick={handleApprovePending} disabled={isUpdating}>
                    {isUpdating ? 'Đang xử lý...' : (pendingReq.requestType === 'reason_to_sick' ? 'Đồng ý chuyển' : 'Đồng ý duyệt phép')}
                  </Button>
                </>
              )}

              {selectedRecord.status === 'absent_kp' && canActOnKp && !(isAdminOrVip && isPendingApproval) && (
                <Button variant="primary" onClick={handleUpdateStatus} disabled={isUpdating}>
                  {isUpdating
                    ? 'Đang gửi...'
                    : isAdminOrVip
                      ? 'Duyệt phép & Lưu'
                      : (isPendingApproval ? 'Cập nhật yêu cầu duyệt phép' : 'Gửi yêu cầu duyệt phép')}
                </Button>
              )}

              {canGiamthiConvertReason && (
                <Button variant="primary" onClick={handleUpdateStatus} disabled={isUpdating}>
                  {isUpdating
                    ? 'Đang gửi...'
                    : (isPendingApproval ? 'Cập nhật yêu cầu chuyển' : 'Gửi yêu cầu chuyển sang Bệnh')}
                </Button>
              )}

              {canAdminEditP && (
                <Button variant={adminTargetStatus === 'absent_kp' ? 'danger' : 'primary'} onClick={handleUpdateStatus} disabled={isUpdating}>
                  {isUpdating
                    ? 'Đang cập nhật...'
                    : adminTargetStatus === 'absent_kp'
                      ? 'Chuyển sang Không phép & Lưu'
                      : 'Cập nhật lý do & Lưu'}
                </Button>
              )}
            </div>
          </div>
        </div>,
        document.body
      );
      })()}
    </>
  );
}
