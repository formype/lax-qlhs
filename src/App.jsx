import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MemoryRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { BottomNav } from './components/layout/BottomNav';
import { Dashboard } from './pages/Dashboard';
import { Features } from './pages/Features';
import { AddViolation } from './pages/AddViolation';
import { Search } from './pages/Search';
import { Settings } from './pages/Settings';
import { Login } from './pages/Login';
import { ManageClasses } from './pages/ManageClasses';
import { ManageExtraClasses } from './pages/ManageExtraClasses';
import { ManageExtraClassStudents } from './pages/ManageExtraClassStudents';
import { ManageLinkedSubjects } from './pages/ManageLinkedSubjects';
import { ManageLinkedClassStudents } from './pages/ManageLinkedClassStudents';
import { ManageStudents } from './pages/ManageStudents';
import { ManageTeachers } from './pages/ManageTeachers';
import { TeacherList } from './pages/TeacherList';
import { ExtraClassStudentList } from './pages/ExtraClassStudentList';
import { LinkedClassStudentList } from './pages/LinkedClassStudentList';
import { Ic3Schedule } from './pages/Ic3Schedule';
import { Attendance } from './pages/Attendance';
import { ExtraClassAttendance } from './pages/ExtraClassAttendance';
import { ExtraClassTracking } from './pages/ExtraClassTracking';
import { ExtraClassSchedule } from './pages/ExtraClassSchedule';
import { AttendanceSearch } from './pages/AttendanceSearch';
import { LeaveApproval } from './pages/LeaveApproval';
import { StudentList } from './pages/StudentList';
import { BoardingAttendance } from './pages/BoardingAttendance';
import { DailyLog } from './pages/DailyLog';
import { DailyLogList } from './pages/DailyLogList';
import { ClassSanitation } from './pages/ClassSanitation';
import { WeeklyEmulation } from './pages/WeeklyEmulation';
import { WeeklyEmulationTracking } from './pages/WeeklyEmulationTracking';
import { Statistics } from './pages/Statistics';
import { AccountSettings } from './pages/AccountSettings';
import { ManageAccounts } from './pages/ManageAccounts';
import { ManageUpdates } from './pages/ManageUpdates';
import { ManageNotifications } from './pages/ManageNotifications';
import { Notifications } from './pages/Notifications';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { canViewIc3Schedule } from './lib/ic3Schedule';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { getSystemConfig } from './lib/firebase';
import { APP_VERSION, isUpdateRequired } from './config';
import {
  getInstalledBundleStatus,
  markWebOtaSeen,
  performInAppOtaUpdate,
  shouldApplyOtaUpdate
} from './lib/otaUpdater';
import { Button } from './components/ui/Button';
import { ChristmasEffects } from './components/ui/ChristmasEffects';
import { TetEffects } from './components/ui/TetEffects';
import { AnnouncementModal } from './components/ui/AnnouncementModal';
import { RefreshCw, X } from 'lucide-react';
import './App.css';
import './styles/christmas-theme.css';
import './styles/tet-theme.css';

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, isMaintenanceMode, ic3AccessConfig } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" />;
  }

  // Chế độ bảo trì: Tất cả tài khoản không phải vip-admin chỉ được ở trang / (Dashboard)
  if (isMaintenanceMode && !user.role?.includes('vip-admin') && location.pathname !== '/') {
    return <Navigate to="/" replace />;
  }

  if (user.blockedPages && user.blockedPages.includes(location.pathname)) {
    alert("Bạn không có quyền truy cập vào trang này!");
    return <Navigate to="/" replace />;
  }

  const isAdmin = user.role.includes('admin') || user.role.includes('vip-admin');
  const isGiamthi = user.role.includes('giamthi');

  if (allowedRoles && Array.isArray(allowedRoles)) {
    const hasRole = allowedRoles.some(r => user.role?.includes(r));
    if (!hasRole) {
      alert("Bạn không có quyền truy cập chức năng này!");
      return <Navigate to="/" replace />;
    }
  }

  if (!isAdmin && !isGiamthi && (
      location.pathname === '/add' || 
      location.pathname === '/attendance' ||
      location.pathname === '/extra-class-attendance' ||
      location.pathname === '/class-sanitation'
  )) {
    alert("Giáo viên không có quyền truy cập chức năng này!");
    return <Navigate to="/" replace />;
  }

  if (!isAdmin && (
      location.pathname === '/classes' || 
      location.pathname === '/students' ||
      location.pathname === '/extra-classes' ||
      location.pathname === '/extra-class-students' ||
      location.pathname === '/linked-subjects' ||
      location.pathname === '/linked-class-students' ||
      location.pathname === '/weekly-emulation'
  )) {
    alert("Bạn không có quyền truy cập chức năng này!");
    return <Navigate to="/" replace />;
  }

  if (location.pathname === '/ic3-schedule' && !canViewIc3Schedule(user, ic3AccessConfig)) {
    alert("Bạn không có quyền truy cập trang TKB IC3!");
    return <Navigate to="/" replace />;
  }

  return children;
};

const MainLayout = ({ children }) => {
  const { user, isMaintenanceMode } = useAuth();
  const hideNav = isMaintenanceMode && !user?.role?.includes('vip-admin');

  return (
    <>
      <div className="main-content">
        {children}
      </div>
      {!hideNav && <BottomNav />}
    </>
  );
};

const UpdateChecker = () => {
  const { user, systemConfig } = useAuth();
  const [showUpdate, setShowUpdate] = useState(false);
  const [downloadLink, setDownloadLink] = useState('');

  const [otaState, setOtaState] = useState({
    active: false,
    status: 'idle',
    progress: 0,
    version: '',
    notes: '',
    error: ''
  });
  const isUpdatingRef = useRef(false);
  const dismissedSessionOtaRef = useRef('');
  const latestConfigRef = useRef(systemConfig);
  latestConfigRef.current = systemConfig;

  const startOtaInstall = useCallback(async (config, mode, targetBuildId) => {
    if (isUpdatingRef.current) return;
    isUpdatingRef.current = true;

    if (mode === 'web_reload') {
      markWebOtaSeen(targetBuildId);
      setOtaState({
        active: true,
        status: 'reloading',
        progress: 100,
        version: config.otaVersion || '',
        notes: config.otaNotes || '',
        error: ''
      });
      setTimeout(() => {
        window.location.reload();
      }, 1200);
      return;
    }

    setOtaState({
      active: true,
      status: 'downloading',
      progress: 0,
      version: config.otaVersion || '',
      notes: config.otaNotes || '',
      error: ''
    });

    try {
      await performInAppOtaUpdate(config, (percent) => {
        setOtaState((prev) => ({
          ...prev,
          progress: percent
        }));
      });
    } catch (err) {
      isUpdatingRef.current = false;
      setOtaState((prev) => ({
        ...prev,
        status: 'error',
        error: err?.message || 'Không thể tải gói cập nhật. Vui lòng kiểm tra kết nối mạng.'
      }));
    }
  }, []);

  const evaluateConfig = useCallback(
    async (incomingConfig) => {
      try {
        const config = incomingConfig || (await getSystemConfig());
        if (!config) return;

        const bundleStatus = await getInstalledBundleStatus();
        const nativeVersion = bundleStatus.builtinVersion || APP_VERSION;

        // APK fallback prompt applies only to native Android builds (never iPhone Safari PWA / Web)
        if (
          Capacitor.isNativePlatform() &&
          config.latestVersion &&
          isUpdateRequired(nativeVersion, config.latestVersion)
        ) {
          setDownloadLink(config.downloadLink || '');
          setShowUpdate(true);
          return;
        }
        setShowUpdate(false);

        const otaDecision = shouldApplyOtaUpdate(config, bundleStatus);
        if (!otaDecision.needed) return;
        if (dismissedSessionOtaRef.current === otaDecision.targetBuildId) return;

        await startOtaInstall(config, otaDecision.mode, otaDecision.targetBuildId);
      } catch (error) {
        console.error('Error checking update:', error);
      }
    },
    [startOtaInstall]
  );

  useEffect(() => {
    evaluateConfig(systemConfig);
  }, [systemConfig, user, evaluateConfig]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        evaluateConfig();
      }
    };
    const handlePageShow = () => {
      evaluateConfig();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);

    let appStateListener;
    const setupListener = async () => {
      appStateListener = await CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          evaluateConfig();
        }
      });
    };
    setupListener();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      if (appStateListener) {
        appStateListener.remove();
      }
    };
  }, [evaluateConfig]);

  if (otaState.active) {
    const isError = otaState.status === 'error';
    return (
      <div className="modal-overlay" style={{ zIndex: 10000 }}>
        <div
          className="modal-content"
          style={{
            maxWidth: '390px',
            textAlign: 'center',
            padding: '28px 24px',
            borderRadius: '18px'
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              margin: '0 auto 14px',
              borderRadius: '14px',
              background: isError ? 'rgba(239, 68, 68, 0.12)' : 'rgba(37, 99, 235, 0.12)',
              color: isError ? '#ef4444' : '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <RefreshCw size={24} className={!isError ? 'animate-spin' : ''} />
          </div>

          <h3 style={{ margin: '0 0 6px', fontSize: '1.12rem', fontWeight: 700, color: 'var(--text-color)' }}>
            {isError
              ? 'Cập nhật bị gián đoạn'
              : otaState.status === 'reloading'
                ? 'Đang áp dụng bản mới...'
                : 'Đang tự động cập nhật'}
          </h3>

          {otaState.version && (
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#2563eb', marginBottom: '10px' }}>
              Phiên bản {otaState.version}
            </div>
          )}

          {otaState.notes && !isError && (
            <p className="text-muted" style={{ fontSize: '0.84rem', marginBottom: '14px' }}>
              {otaState.notes}
            </p>
          )}

          {isError ? (
            <>
              <p className="text-muted" style={{ fontSize: '0.85rem', marginBottom: '18px' }}>
                {otaState.error}
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    const targetId =
                      latestConfigRef.current?.otaBuildId || latestConfigRef.current?.otaVersion || '';
                    dismissedSessionOtaRef.current = targetId;
                    setOtaState((prev) => ({ ...prev, active: false }));
                  }}
                >
                  Để sau
                </Button>
                <Button
                  fullWidth
                  onClick={() => {
                    const cfg = latestConfigRef.current;
                    if (cfg) {
                      startOtaInstall(cfg, 'native_ota', cfg.otaBuildId || cfg.otaVersion || '');
                    }
                  }}
                >
                  Thử lại
                </Button>
              </div>
            </>
          ) : (
            <>
              <div
                style={{
                  width: '100%',
                  height: '8px',
                  borderRadius: '999px',
                  background: 'rgba(148, 163, 184, 0.25)',
                  overflow: 'hidden',
                  marginBottom: '8px'
                }}
              >
                <div
                  style={{
                    width: `${Math.max(8, otaState.progress)}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: 'linear-gradient(90deg, #2563eb, #3b82f6)',
                    transition: 'width 0.25s ease'
                  }}
                />
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' }}>
                {otaState.progress}%
              </div>
              <p className="text-muted" style={{ fontSize: '0.76rem', margin: 0 }}>
                Cập nhật trực tiếp trong ứng dụng, không cần tải file APK.
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!showUpdate) return null;

  return (
    <div className="modal-overlay" style={{ zIndex: 9999 }}>
      <div className="modal-content" style={{ maxWidth: '400px', textAlign: 'center', padding: '32px', position: 'relative' }}>
        <button 
          onClick={() => setShowUpdate(false)}
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--danger)',
            padding: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%',
          }}
        >
          <X size={24} />
        </button>
        <h3 style={{ color: 'var(--danger)', marginBottom: '16px', fontSize: '1.25rem', fontWeight: 700 }}>Cần cài đặt bản APK mới!</h3>
        <p className="text-muted mb-4">Phiên bản lõi ứng dụng trên máy đã cũ, vui lòng tải bản cài đặt mới nhất để tiếp tục sử dụng.</p>
        <div className="flex-col gap-3">
          <a href={downloadLink} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
            <Button fullWidth>Tải xuống bản cài đặt APK</Button>
          </a>
          {user?.role?.includes('vip-admin') && (
            <Button variant="secondary" fullWidth onClick={() => setShowUpdate(false)}>
              Bỏ qua (Dành cho VIP Admin)
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeTheme } = useAuth();

  useEffect(() => {
    const listenerPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (location.pathname === '/') {
        CapacitorApp.exitApp();
      } else if (location.pathname === '/features' || location.pathname === '/settings') {
        navigate('/', { replace: true });
      } else {
        navigate(-1);
      }
    });

    return () => {
      listenerPromise.then(listener => {
        if (listener) listener.remove();
      });
    };
  }, [location.pathname, navigate]);

  return (
    <div className="app-shell">
      {activeTheme === 'christmas' && <ChristmasEffects />}
      {activeTheme === 'tet' && <TetEffects />}
      <UpdateChecker />
      <AnnouncementModal />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<ProtectedRoute><MainLayout><Dashboard /></MainLayout></ProtectedRoute>} />
        <Route path="/features" element={<ProtectedRoute><MainLayout><Features /></MainLayout></ProtectedRoute>} />
        <Route path="/add" element={<ProtectedRoute><MainLayout><AddViolation /></MainLayout></ProtectedRoute>} />
        <Route path="/search" element={<ProtectedRoute><MainLayout><Search /></MainLayout></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><MainLayout><Settings /></MainLayout></ProtectedRoute>} />
        <Route path="/account-settings" element={<ProtectedRoute><MainLayout><AccountSettings /></MainLayout></ProtectedRoute>} />
        <Route path="/manage-accounts" element={<ProtectedRoute><MainLayout><ManageAccounts /></MainLayout></ProtectedRoute>} />
        <Route path="/manage-notifications" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageNotifications /></MainLayout></ProtectedRoute>} />
        <Route path="/manage-updates" element={<ProtectedRoute><MainLayout><ManageUpdates /></MainLayout></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><MainLayout><Notifications /></MainLayout></ProtectedRoute>} />
        <Route path="/classes" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageClasses /></MainLayout></ProtectedRoute>} />
        <Route path="/extra-classes" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageExtraClasses /></MainLayout></ProtectedRoute>} />
        <Route path="/extra-class-students" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageExtraClassStudents /></MainLayout></ProtectedRoute>} />
        <Route path="/linked-subjects" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageLinkedSubjects /></MainLayout></ProtectedRoute>} />
        <Route path="/linked-class-students" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageLinkedClassStudents /></MainLayout></ProtectedRoute>} />
        <Route path="/students" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><ManageStudents /></MainLayout></ProtectedRoute>} />
        <Route path="/teachers" element={<ProtectedRoute allowedRoles={['vip-admin']}><MainLayout><ManageTeachers /></MainLayout></ProtectedRoute>} />
        <Route path="/teacher-list" element={<ProtectedRoute allowedRoles={['vip-admin']}><MainLayout><TeacherList /></MainLayout></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><Settings /></MainLayout></ProtectedRoute>} />
        <Route path="/attendance" element={<ProtectedRoute><MainLayout><Attendance /></MainLayout></ProtectedRoute>} />
        <Route path="/extra-class-attendance" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi']}><MainLayout><ExtraClassAttendance /></MainLayout></ProtectedRoute>} />
        <Route path="/daily-log" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi']}><MainLayout><DailyLog /></MainLayout></ProtectedRoute>} />
        <Route path="/daily-log-list" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi']}><MainLayout><DailyLogList /></MainLayout></ProtectedRoute>} />
        <Route path="/attendance-search" element={<ProtectedRoute><MainLayout><AttendanceSearch /></MainLayout></ProtectedRoute>} />
        <Route path="/leave-approval" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><LeaveApproval /></MainLayout></ProtectedRoute>} />
        <Route path="/boarding-attendance" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi']}><MainLayout><BoardingAttendance /></MainLayout></ProtectedRoute>} />
        <Route path="/student-list" element={<ProtectedRoute><MainLayout><StudentList /></MainLayout></ProtectedRoute>} />
        <Route path="/extra-class-student-list" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi', 'giaovien']}><MainLayout><ExtraClassStudentList /></MainLayout></ProtectedRoute>} />
        <Route path="/linked-class-student-list" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi', 'giaovien']}><MainLayout><LinkedClassStudentList /></MainLayout></ProtectedRoute>} />
        <Route path="/ic3-schedule" element={<ProtectedRoute><MainLayout><Ic3Schedule /></MainLayout></ProtectedRoute>} />
        <Route path="/extra-class-tracking" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi']}><MainLayout><ExtraClassTracking /></MainLayout></ProtectedRoute>} />
        <Route path="/extra-class-schedule" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi', 'giaovien']}><MainLayout><ExtraClassSchedule /></MainLayout></ProtectedRoute>} />
        <Route path="/class-sanitation" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin', 'giamthi']}><MainLayout><ClassSanitation /></MainLayout></ProtectedRoute>} />
        <Route path="/weekly-emulation" element={<ProtectedRoute allowedRoles={['admin', 'vip-admin']}><MainLayout><WeeklyEmulation /></MainLayout></ProtectedRoute>} />
        <Route path="/weekly-emulation-tracking" element={<ProtectedRoute><MainLayout><WeeklyEmulationTracking /></MainLayout></ProtectedRoute>} />
        <Route path="/statistics" element={<ProtectedRoute><MainLayout><Statistics /></MainLayout></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function App() {
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname !== '/' || window.location.search || window.location.hash)
    ) {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  return (
    <AuthProvider>
      <Router initialEntries={['/']}>
        <AppRoutes />
      </Router>
    </AuthProvider>
  );
}

export default App;
