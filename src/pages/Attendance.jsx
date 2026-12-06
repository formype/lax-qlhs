import React, { useState, useEffect } from 'react';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { fetchClasses, fetchStudents, saveAttendance, getAttendanceForDateClass, createNotification, isStudentDroppedOut } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { CheckCircle, XCircle, UserCheck } from 'lucide-react';
import { format } from 'date-fns';
import './Attendance.css';

const STATUS_OPTIONS = [
  { key: 'present', label: 'Có mặt', icon: CheckCircle, color: '#10b981' },
  { key: 'absent_kp', label: 'Vắng mặt', icon: XCircle, color: '#ef4444' },
  { key: 'absent_p', label: 'Vắng mặt', icon: XCircle, color: '#ef4444' },
  { key: 'absent', label: 'Vắng mặt', icon: XCircle, color: '#ef4444' }
];

export function Attendance() {
  const { user } = useAuth();
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [session, setSession] = useState(new Date().getHours() < 12 ? 'Sáng' : 'Chiều');
  const dateInputRef = React.useRef(null);
  const [attendance, setAttendance] = useState({});
  const attendanceRef = React.useRef({});
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadClasses = async () => {
      const classesData = await fetchClasses();
      setClasses(classesData);
    };
    loadClasses();
  }, []);

  useEffect(() => {
    const loadClassData = async () => {
      if (!selectedClass || !date) {
        setStudents([]);
        setAttendance({});
        attendanceRef.current = {};
        return;
      }

      setLoading(true);
      try {
        const [studentsData, existingData] = await Promise.all([
          fetchStudents({ className: selectedClass }),
          getAttendanceForDateClass(date, session, selectedClass)
        ]);

        setStudents(studentsData);

        const newAtt = {};
        if (existingData && existingData.records) {
          studentsData.forEach(s => {
            if (!isStudentDroppedOut(s)) {
              newAtt[s.id] = existingData.records[s.id] || 'present';
            }
          });
        } else {
          studentsData.forEach(s => {
            if (!isStudentDroppedOut(s)) {
              newAtt[s.id] = 'present';
            }
          });
        }
        setAttendance(newAtt);
        attendanceRef.current = newAtt;
      } catch (err) {
        console.error("Failed to load class data", err);
      }
      setLoading(false);
    };

    loadClassData();
  }, [selectedClass, date, session]);

  const toggleStatus = (studentId) => {
    const targetStudent = students.find(s => s.id === studentId);
    if (isStudentDroppedOut(targetStudent)) return;
    setAttendance(prev => {
      const current = prev[studentId] || 'present';
      let nextStatus = 'present';
      if (current === 'present') {
        nextStatus = 'absent_kp';
      } else if (current.startsWith('absent')) {
        nextStatus = 'present';
      }
      
      const newState = { ...prev, [studentId]: nextStatus };
      attendanceRef.current = newState;
      return newState;
    });
  };

  const activeStudents = students.filter(s => !isStudentDroppedOut(s));

  const handleSave = async () => {
    if (!selectedClass || !date || activeStudents.length === 0) return;
    setSaving(true);
    const payload = {};
    activeStudents.forEach(s => {
      payload[s.id] = attendanceRef.current[s.id] || 'present';
    });
    const result = await saveAttendance(date, session, selectedClass, payload, user?.fullName || user?.username || 'Hệ thống');
    setSaving(false);
    
    if (result.success) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      
      // Send notifications for absentees
      const updaterName = user?.fullName || user?.username || 'Hệ thống';
      
      // Count absentees
      let absentCount = 0;
      Object.values(payload).forEach(status => {
        if (status === 'absent_kp' || status === 'absent_p' || status === 'absent') absentCount++;
      });

      // 1. Send Class-level notification (Only to homeroom teacher)
      // targetRoles is empty so Admins do not receive this to avoid spam.
      // targetClasses contains the class name so the teacher of this class receives it.
      createNotification(
        `Tài khoản ${updaterName} đã điểm danh lớp ${selectedClass}. Có ${absentCount} học sinh vắng.`,
        [], 
        [selectedClass], 
        {
          type: 'attendance_class',
          className: selectedClass,
          date: date,
          session: session,
          absentCount: absentCount,
          updatedBy: updaterName
        }
      );
      
    } else {
      alert("Lưu thất bại. Chi tiết lỗi: " + result.error);
    }
  };

  const getStatusInfo = (status) => {
    return STATUS_OPTIONS.find(s => s.key === status) || STATUS_OPTIONS[0];
  };

  const summary = {
    present: activeStudents.filter(s => (attendance[s.id] || 'present') === 'present').length,
    absent: activeStudents.filter(s => (attendance[s.id] || 'present').startsWith('absent')).length,
  };

  const formatDateToVN = (dateStr) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  };

  const classOptions = [
    { value: '', label: '-- Chọn lớp --' },
    ...classes.map(c => ({ value: c.tenlop, label: c.tenlop }))
  ];

  return (
    <>
      <Header title="Điểm danh" />
      <div className="attendance-content">
        <Card>
          <CardBody className="flex-col gap-3">
            <div className="flex-row gap-2">
              <Select
                label="Chọn lớp"
                options={classOptions}
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="flex-1"
              />
              <div className="input-group" style={{ maxWidth: '140px', position: 'relative' }}>
                <label className="input-label">Ngày</label>
                <input
                  type="text"
                  className="input-field"
                  value={formatDateToVN(date)}
                  onClick={() => dateInputRef.current?.showPicker()}
                  readOnly
                  style={{ cursor: 'pointer' }}
                />
                <input
                  type="date"
                  ref={dateInputRef}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  style={{ position: 'absolute', opacity: 0, width: 0, height: 0, bottom: 0 }}
                />
              </div>
              
              <div className="flex-row gap-2 mt-2">
                <Select
                  label="Buổi học"
                  options={[
                    { value: 'Sáng', label: 'Buổi Sáng' },
                    { value: 'Chiều', label: 'Buổi Chiều' }
                  ]}
                  value={session}
                  onChange={(e) => setSession(e.target.value)}
                  className="flex-1"
                />
              </div>
            </div>
          </CardBody>
        </Card>

        {selectedClass && students.length > 0 && !loading && (
          <>
            <Button fullWidth onClick={handleSave} className="mb-3" disabled={saving}>
              <UserCheck size={18} />
              {saving ? 'Đang lưu...' : saved ? 'Đã lưu ✓' : 'Lưu điểm danh'}
            </Button>

            {/* Summary bar */}
            <div className="attendance-summary">
              <div className="summary-item">
                <CheckCircle size={14} color="#10b981" />
                <span>{summary.present}</span>
              </div>
              <div className="summary-item">
                <XCircle size={14} color="#ef4444" />
                <span>{summary.absent}</span>
              </div>
              <span className="text-muted text-xs">Tổng: {activeStudents.length}</span>
            </div>

            {/* Student list */}
            <div className="attendance-list">
              {students.map((s, idx) => {
                const droppedOut = isStudentDroppedOut(s);
                const status = attendance[s.id] || 'present';
                const info = getStatusInfo(status);
                const StatusIcon = info.icon;

                return (
                  <div
                    key={s.id}
                    className="attendance-row"
                    onClick={() => !droppedOut && toggleStatus(s.id)}
                    style={droppedOut ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                  >
                    <div className="attendance-idx">{idx + 1}</div>
                    <div className="attendance-info">
                      <div className="attendance-name" style={droppedOut ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>
                        {s.hoten}
                      </div>
                      <div className="text-muted text-xs" style={droppedOut ? { textDecoration: 'line-through' } : undefined}>{s.mahs}</div>
                    </div>
                    
                    <div className="attendance-actions" onClick={e => e.stopPropagation()}>
                      {droppedOut ? (
                        <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626' }}>
                          Nghỉ bỏ học
                        </span>
                      ) : (
                        <button
                          className="attendance-status-btn"
                          style={{ backgroundColor: info.color + '18', color: info.color }}
                          onClick={() => toggleStatus(s.id)}
                        >
                          <StatusIcon size={16} />
                          <span>{info.label}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {selectedClass && !loading && students.length === 0 && (
          <p className="text-muted text-center mt-4">Không có học sinh trong lớp này.</p>
        )}

        {loading && (
          <p className="text-muted text-center mt-4">Đang tải dữ liệu...</p>
        )}
      </div>
    </>
  );
}
