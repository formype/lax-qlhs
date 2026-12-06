import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { getRecentViolations, getAttendanceByDate, fetchStudents, isStudentDroppedOut } from '../lib/firebase';
import { format, isToday, isThisWeek, parseISO } from 'date-fns';
import { AlertCircle, Clock, ShieldAlert, TrendingUp, CheckCircle, UserCheck, UserX, Wrench } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { APP_VERSION } from '../config';
import './Dashboard.css';

export function Dashboard() {
  const { user, logout, isMaintenanceMode } = useAuth();
  const navigate = useNavigate();
  const [violations, setViolations] = useState([]);
  const [attendanceStats, setAttendanceStats] = useState({ 
    present: 0, 
    absent: 0, 
    attended: 0,
    unattended: 0,
    unattendedClasses: [],
    session: '' 
  });
  const [loading, setLoading] = useState(true);

  const isVipAdmin = user?.role?.includes('vip-admin');

  useEffect(() => {
    if (isMaintenanceMode && !isVipAdmin) {
      setLoading(false);
      return;
    }

    const fetchStats = async () => {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const [data, attendanceData, studentsData] = await Promise.all([
        getRecentViolations(),
        getAttendanceByDate(todayStr),
        fetchStudents()
      ]);
      setViolations(data);

      const isGlobalView = user?.role?.some(r => ['admin', 'vip-admin', 'giamthi'].includes(r));
      const teacherClass = user?.teacherClass;
      const currentSession = new Date().getHours() < 12 ? 'Sáng' : 'Chiều';

      let totalStudents = 0;
      let validStudents = studentsData.filter(s => !isStudentDroppedOut(s));
      if (!isGlobalView && teacherClass) {
        validStudents = validStudents.filter(s => s.tenlop === teacherClass);
      }
      totalStudents = validStudents.length;

      // Group students by class
      const classStudentCounts = {};
      validStudents.forEach(s => {
        const cName = s.tenlop || 'Chưa xếp lớp';
        classStudentCounts[cName] = (classStudentCounts[cName] || 0) + 1;
      });

      let presentCount = 0;
      let absentCount = 0;
      let attendedClasses = new Set();

      attendanceData.forEach(doc => {
        // Filter by class if not global view
        if (!isGlobalView && teacherClass && doc.className !== teacherClass) {
          return;
        }
        // Filter by current session
        if (doc.session !== currentSession) {
          return;
        }

        if (doc.records) {
          attendedClasses.add(doc.className || 'Chưa xếp lớp');
          Object.values(doc.records).forEach(status => {
            if (status === 'present') presentCount++;
            else if (status.startsWith('absent')) absentCount++;
          });
        }
      });
      
      let attendedCount = presentCount + absentCount;
      let unattendedCount = totalStudents - attendedCount;
      if (unattendedCount < 0) unattendedCount = 0;

      let unattendedClassesList = [];
      Object.keys(classStudentCounts).forEach(cName => {
        if (!attendedClasses.has(cName)) {
          unattendedClassesList.push(`${cName}`);
        }
      });

      setAttendanceStats({ 
        present: presentCount, 
        absent: absentCount, 
        attended: attendedCount,
        unattended: unattendedCount,
        unattendedClasses: unattendedClassesList,
        session: currentSession 
      });
      setLoading(false);
    };
    fetchStats();
  }, [user, isMaintenanceMode, isVipAdmin]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (isMaintenanceMode && !isVipAdmin) {
    return (
      <>
        <Header title="Tổng quan" />
        <div className="dashboard-content" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', textAlign: 'center', padding: '24px 16px' }}>
          <div style={{
            width: '88px',
            height: '88px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '20px',
            boxShadow: '0 4px 12px rgba(239, 68, 68, 0.15)'
          }}>
            <Wrench size={42} color="var(--danger, #ef4444)" />
          </div>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            background: 'rgba(239, 68, 68, 0.12)',
            borderRadius: '20px',
            color: 'var(--danger, #ef4444)',
            fontSize: '0.85rem',
            fontWeight: 600,
            marginBottom: '16px'
          }}>
            <AlertCircle size={15} />
            <span>Thông báo bảo trì</span>
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '12px', color: 'var(--text-color)' }}>
            Hệ thống đang được bảo trì, vui lòng quay lại sau.
          </h2>

          <p className="text-muted" style={{ maxWidth: '360px', fontSize: '0.9rem', lineHeight: '1.6', marginBottom: '28px' }}>
            Hệ thống quản lý học sinh hiện đang được tiến hành nâng cấp hoặc bảo trì kỹ thuật. Quý thầy cô và cán bộ vui lòng quay lại sau ít phút.
          </p>

          <div className="flex-col gap-2" style={{ width: '100%', maxWidth: '240px' }}>
            <Button variant="secondary" fullWidth onClick={() => window.location.reload()}>
              Kiểm tra lại
            </Button>
            <Button variant="ghost" fullWidth onClick={handleLogout} style={{ color: 'var(--text-muted)' }}>
              Đăng xuất
            </Button>
          </div>

          <div style={{ textAlign: 'center', marginTop: 'auto', paddingTop: '40px', color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: '1.6' }}>
            <p style={{ marginBottom: '4px' }}>Version: {APP_VERSION}</p>
            <p style={{ margin: 0 }}>© 2026 THCS Lê Anh Xuân</p>
          </div>
        </div>
      </>
    );
  }

  const isGlobalView = user?.role?.some(r => ['admin', 'vip-admin', 'giamthi'].includes(r));
  const isAdmin = user?.role?.some(r => ['admin', 'vip-admin'].includes(r));
  const isGiamthi = user?.role?.includes('giamthi') && !isAdmin;
  const isGiaovien = user?.role?.includes('giaovien') && !isAdmin && !isGiamthi;
  
  const teacherClass = user?.teacherClass;

  const filteredViolations = violations.filter(v => {
    if (isGlobalView) return true;
    if (teacherClass && v.tenlop === teacherClass) return true;
    return false;
  });

  const todayCount = filteredViolations.filter(v => {
    try { return isToday(parseISO(v.ngayvipham)); } catch { return false; }
  }).length;

  const weekCount = filteredViolations.filter(v => {
    try { return isThisWeek(parseISO(v.ngayvipham)); } catch { return false; }
  }).length;

  const pendingCount = filteredViolations.filter(v => v.trangthai === 'Chưa xử lý').length;
  const resolvedCount = filteredViolations.filter(v => v.trangthai === 'Đã xử lý').length;

  return (
    <>
      <Header title="Tổng quan" />
      <div className="dashboard-content">
        {isMaintenanceMode && isVipAdmin && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            borderRadius: '12px',
            padding: '12px 16px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Wrench size={20} color="var(--danger, #ef4444)" />
              <div>
                <strong style={{ color: 'var(--danger, #ef4444)', fontSize: '0.9rem', display: 'block' }}>Hệ thống đang ở chế độ bảo trì</strong>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Các tài khoản giáo viên, giám thị, admin hiện đang bị tạm dừng và chỉ thấy thông báo bảo trì.
                </span>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/settings')} style={{ whiteSpace: 'nowrap' }}>
              Vào Cài đặt
            </Button>
          </div>
        )}

        {user && (
          <div className="welcome-banner">
            <span className="welcome-text">Xin chào, <strong>{user.fullName || user.username}</strong> 👋</span>
          </div>
        )}

        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
          
          {/* STATS FOR ADMIN & GIAMTHI */}
          {(isAdmin || isGiamthi) && (
            <>
              <Card className="stat-card">
                <CardBody className="flex-col gap-2">
                  <div className="flex-row gap-2 text-muted">
                    <UserCheck size={16} color="var(--primary-color)" />
                    <span>Có mặt ({attendanceStats.session || 'Sáng'} - {format(new Date(), 'dd/MM/yyyy')})</span>
                  </div>
                  <div className="stat-number" style={{ color: 'var(--primary-color)' }}>{loading ? '-' : attendanceStats.present}</div>
                </CardBody>
              </Card>
              <Card className="stat-card">
                <CardBody className="flex-col gap-2">
                  <div className="flex-row gap-2 text-muted">
                    <UserX size={16} color="var(--danger)" />
                    <span>Vắng ({attendanceStats.session || 'Sáng'} - {format(new Date(), 'dd/MM/yyyy')})</span>
                  </div>
                  <div className="stat-number" style={{ color: 'var(--danger)' }}>{loading ? '-' : attendanceStats.absent}</div>
                </CardBody>
              </Card>
              <Card className="stat-card">
                <CardBody className="flex-col gap-2">
                  <div className="flex-row gap-2 text-muted">
                    <CheckCircle size={16} color="var(--success)" />
                    <span>Đã điểm danh ({attendanceStats.session || 'Sáng'} - {format(new Date(), 'dd/MM/yyyy')})</span>
                  </div>
                  <div className="stat-number" style={{ color: 'var(--success)' }}>{loading ? '-' : attendanceStats.attended}</div>
                </CardBody>
              </Card>
              <Card className="stat-card">
                <CardBody className="flex-col gap-2">
                  <div className="flex-row gap-2 text-muted">
                    <AlertCircle size={16} color="var(--warning)" />
                    <span>Chưa điểm danh ({attendanceStats.session || 'Sáng'} - {format(new Date(), 'dd/MM/yyyy')})</span>
                  </div>
                  <div className="stat-number" style={{ color: 'var(--warning)' }}>{loading ? '-' : attendanceStats.unattended}</div>
                  {!loading && attendanceStats.unattendedClasses?.length > 0 && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Lớp: {attendanceStats.unattendedClasses.join(', ')}
                    </div>
                  )}
                </CardBody>
              </Card>
            </>
          )}

          {/* PROPOSED STATS FOR GIAOVIEN */}
          {isGiaovien && (
            <>
              {teacherClass && (
                <>
                  <Card className="stat-card">
                    <CardBody className="flex-col gap-2">
                      <div className="flex-row gap-2 text-muted">
                        <UserX size={16} color="var(--danger)" />
                        <span>HS Lớp {teacherClass} vắng ({attendanceStats.session || 'Sáng'})</span>
                      </div>
                      <div className="stat-number" style={{ color: 'var(--danger)' }}>{loading ? '-' : attendanceStats.absent}</div>
                    </CardBody>
                  </Card>
                  <Card className="stat-card">
                    <CardBody className="flex-col gap-2">
                      <div className="flex-row gap-2 text-muted">
                        <AlertCircle size={16} color="var(--warning)" />
                        <span>Lỗi vi phạm lớp {teacherClass} (Tuần này)</span>
                      </div>
                      <div className="stat-number" style={{ color: 'var(--warning)' }}>{loading ? '-' : weekCount}</div>
                    </CardBody>
                  </Card>
                </>
              )}
            </>
          )}

        </div>

        <div style={{ textAlign: 'center', marginTop: 'auto', paddingBottom: '20px', color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: '1.6' }}>
          <p style={{ marginBottom: '4px' }}>Version: {APP_VERSION}</p>
          <p style={{ marginBottom: '4px' }}>© 2026 THCS Lê Anh Xuân. All rights reserved.</p>
          <p style={{ margin: 0 }}>Ứng dụng được phát triển bởi Formype. Mọi chi tiết xin liên hệ tvhnhan.laxq11@hcm.edu.vn</p>
        </div>
      </div>
    </>
  );
}
