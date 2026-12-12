import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import {
  SchoolBuildingIcon,
  StudentAddIcon,
  TeacherCapIcon,
  ViolationWarnIcon,
  AttendanceCheckIcon,
  DailyLogBookIcon,
  StudentGroupIcon,
  TeacherBadgeIcon,
  AttendanceCalIcon,
  LeaveApproveIcon,
  BoardingMealIcon,
  ViolationListIcon,
  DailyLogArchiveIcon,
  StatisticsChartIcon,
  LinkedSubjectBooksIcon,
  ExtraClassSparkleIcon,
  ExtraStudentBadgeIcon,
  ExtraAttendanceListIcon,
  ExtraStudentGroupIcon,
  ExtraTrackingClockIcon,
  ExtraScheduleGridIcon,
  Ic3ScheduleIcon,
  SanitationCleanIcon,
  EmulationTrophyIcon,
  EmulationMedalIcon
} from '../components/icons/FeatureIcons';
import { useAuth } from '../contexts/AuthContext';
import { canViewIc3Schedule } from '../lib/ic3Schedule';
import './Features.css';

const FEATURE_SECTIONS = [
  {
    title: 'Nhập thông tin',
    icon: '📝',
    items: [
      {
        label: 'Nhập thông tin lớp',
        icon: SchoolBuildingIcon,
        bg: 'rgba(14, 165, 233, 0.16)',
        border: 'rgba(14, 165, 233, 0.28)',
        shadow: 'rgba(14, 165, 233, 0.24)',
        path: '/classes'
      },
      {
        label: 'Nhập thông tin học sinh',
        icon: StudentAddIcon,
        bg: 'rgba(139, 92, 246, 0.16)',
        border: 'rgba(139, 92, 246, 0.28)',
        shadow: 'rgba(139, 92, 246, 0.24)',
        path: '/students'
      },
      {
        label: 'Nhập thông tin giáo viên',
        icon: TeacherCapIcon,
        bg: 'rgba(236, 72, 153, 0.16)',
        border: 'rgba(236, 72, 153, 0.28)',
        shadow: 'rgba(236, 72, 153, 0.24)',
        path: '/teachers'
      },
      {
        label: 'Nhập thông tin vi phạm',
        icon: ViolationWarnIcon,
        bg: 'rgba(245, 158, 11, 0.16)',
        border: 'rgba(245, 158, 11, 0.28)',
        shadow: 'rgba(245, 158, 11, 0.24)',
        path: '/add'
      },
      {
        label: 'Điểm danh',
        icon: AttendanceCheckIcon,
        bg: 'rgba(16, 185, 129, 0.16)',
        border: 'rgba(16, 185, 129, 0.28)',
        shadow: 'rgba(16, 185, 129, 0.24)',
        path: '/attendance'
      },
      {
        label: 'Ghi nhận trong ngày',
        icon: DailyLogBookIcon,
        bg: 'rgba(244, 63, 94, 0.16)',
        border: 'rgba(244, 63, 94, 0.28)',
        shadow: 'rgba(244, 63, 94, 0.24)',
        path: '/daily-log',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
    ]
  },
  {
    title: 'Quản lý',
    icon: '📋',
    items: [
      {
        label: 'Danh sách học sinh',
        icon: StudentGroupIcon,
        bg: 'rgba(99, 102, 241, 0.16)',
        border: 'rgba(99, 102, 241, 0.28)',
        shadow: 'rgba(99, 102, 241, 0.24)',
        path: '/student-list'
      },
      {
        label: 'Danh sách giáo viên',
        icon: TeacherBadgeIcon,
        bg: 'rgba(244, 63, 94, 0.16)',
        border: 'rgba(244, 63, 94, 0.28)',
        shadow: 'rgba(244, 63, 94, 0.24)',
        path: '/teacher-list'
      },
      {
        label: 'Chuyên cần',
        icon: AttendanceCalIcon,
        bg: 'rgba(16, 185, 129, 0.16)',
        border: 'rgba(16, 185, 129, 0.28)',
        shadow: 'rgba(16, 185, 129, 0.24)',
        path: '/attendance-search'
      },
      {
        label: 'Duyệt phép',
        icon: LeaveApproveIcon,
        bg: 'rgba(5, 150, 105, 0.16)',
        border: 'rgba(5, 150, 105, 0.28)',
        shadow: 'rgba(5, 150, 105, 0.24)',
        path: '/leave-approval',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Theo dõi bán trú',
        icon: BoardingMealIcon,
        bg: 'rgba(139, 92, 246, 0.16)',
        border: 'rgba(139, 92, 246, 0.28)',
        shadow: 'rgba(139, 92, 246, 0.24)',
        path: '/boarding-attendance',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Danh sách vi phạm',
        icon: ViolationListIcon,
        bg: 'rgba(239, 68, 68, 0.16)',
        border: 'rgba(239, 68, 68, 0.28)',
        shadow: 'rgba(239, 68, 68, 0.24)',
        path: '/search'
      },
      {
        label: 'Danh sách ghi nhận',
        icon: DailyLogArchiveIcon,
        bg: 'rgba(244, 63, 94, 0.16)',
        border: 'rgba(244, 63, 94, 0.28)',
        shadow: 'rgba(244, 63, 94, 0.24)',
        path: '/daily-log-list',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Thống kê',
        icon: StatisticsChartIcon,
        bg: 'rgba(249, 115, 22, 0.16)',
        border: 'rgba(249, 115, 22, 0.28)',
        shadow: 'rgba(249, 115, 22, 0.24)',
        path: '/statistics'
      },
    ]
  },
  {
    title: 'Chương trình liên kết',
    icon: '📚',
    items: [
      {
        label: 'Thông tin lớp liên kết',
        icon: LinkedSubjectBooksIcon,
        bg: 'rgba(99, 102, 241, 0.16)',
        border: 'rgba(99, 102, 241, 0.28)',
        shadow: 'rgba(99, 102, 241, 0.24)',
        path: '/linked-subjects',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Nhập thông tin học sinh lớp liên kết',
        icon: ExtraStudentBadgeIcon,
        bg: 'rgba(16, 185, 129, 0.16)',
        border: 'rgba(16, 185, 129, 0.28)',
        shadow: 'rgba(16, 185, 129, 0.24)',
        path: '/linked-class-students',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Danh sách học sinh các lớp liên kết',
        icon: ExtraStudentGroupIcon,
        bg: 'rgba(245, 158, 11, 0.16)',
        border: 'rgba(245, 158, 11, 0.28)',
        shadow: 'rgba(245, 158, 11, 0.24)',
        path: '/linked-class-student-list',
        roles: ['admin', 'vip-admin', 'giamthi', 'giaovien']
      },
      {
        label: 'TKB IC3',
        icon: Ic3ScheduleIcon,
        bg: 'rgba(37, 99, 235, 0.16)',
        border: 'rgba(37, 99, 235, 0.28)',
        shadow: 'rgba(37, 99, 235, 0.24)',
        path: '/ic3-schedule'
      }
    ]
  },
  {
    title: 'Ngoại khóa',
    icon: '🎯',
    items: [
      {
        label: 'Nhập thông tin lớp ngoại khóa',
        icon: ExtraClassSparkleIcon,
        bg: 'rgba(139, 92, 246, 0.16)',
        border: 'rgba(139, 92, 246, 0.28)',
        shadow: 'rgba(139, 92, 246, 0.24)',
        path: '/extra-classes',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Nhập thông tin học sinh ngoại khóa',
        icon: ExtraStudentBadgeIcon,
        bg: 'rgba(16, 185, 129, 0.16)',
        border: 'rgba(16, 185, 129, 0.28)',
        shadow: 'rgba(16, 185, 129, 0.24)',
        path: '/extra-class-students',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Điểm danh ngoại khóa',
        icon: ExtraAttendanceListIcon,
        bg: 'rgba(14, 165, 233, 0.16)',
        border: 'rgba(14, 165, 233, 0.28)',
        shadow: 'rgba(14, 165, 233, 0.24)',
        path: '/extra-class-attendance',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Danh sách học sinh ngoại khóa',
        icon: ExtraStudentGroupIcon,
        bg: 'rgba(245, 158, 11, 0.16)',
        border: 'rgba(245, 158, 11, 0.28)',
        shadow: 'rgba(245, 158, 11, 0.24)',
        path: '/extra-class-student-list',
        roles: ['admin', 'vip-admin', 'giamthi', 'giaovien']
      },
      {
        label: 'Theo dõi ngoại khóa',
        icon: ExtraTrackingClockIcon,
        bg: 'rgba(236, 72, 153, 0.16)',
        border: 'rgba(236, 72, 153, 0.28)',
        shadow: 'rgba(236, 72, 153, 0.24)',
        path: '/extra-class-tracking',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'TKB ngoại khóa',
        icon: ExtraScheduleGridIcon,
        bg: 'rgba(20, 184, 166, 0.16)',
        border: 'rgba(20, 184, 166, 0.28)',
        shadow: 'rgba(20, 184, 166, 0.24)',
        path: '/extra-class-schedule',
        roles: ['admin', 'vip-admin', 'giamthi', 'giaovien']
      }
    ]
  },
  {
    title: 'Liên đội',
    icon: '🚩',
    items: [
      {
        label: 'Chấm vệ sinh lớp',
        icon: SanitationCleanIcon,
        bg: 'rgba(6, 182, 212, 0.16)',
        border: 'rgba(6, 182, 212, 0.28)',
        shadow: 'rgba(6, 182, 212, 0.24)',
        path: '/class-sanitation',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Tính thi đua tuần',
        icon: EmulationTrophyIcon,
        bg: 'rgba(245, 158, 11, 0.16)',
        border: 'rgba(245, 158, 11, 0.28)',
        shadow: 'rgba(245, 158, 11, 0.24)',
        path: '/weekly-emulation',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Theo dõi thi đua tuần',
        icon: EmulationMedalIcon,
        bg: 'rgba(16, 185, 129, 0.16)',
        border: 'rgba(16, 185, 129, 0.28)',
        shadow: 'rgba(16, 185, 129, 0.24)',
        path: '/weekly-emulation-tracking'
      }
    ]
  }
];

export function Features() {
  const navigate = useNavigate();
  const { user, ic3AccessConfig } = useAuth();

  return (
    <>
      <Header title="Tính năng" />
      <div className="features-content">
        {FEATURE_SECTIONS.map((section) => {
          const isAdmin = user?.role?.includes('admin') || user?.role?.includes('vip-admin');
          const isVipAdmin = user?.role?.includes('vip-admin');
          const isGiamthi = user?.role?.includes('giamthi');
          const isGiaovien = user?.role?.includes('giaovien');
          const hasIc3View = canViewIc3Schedule(user, ic3AccessConfig);

          if (section.title === 'Nhập thông tin' && !isAdmin && !isGiamthi) {
            return null;
          }

          if (section.title === 'Ngoại khóa' && !isAdmin && !isGiamthi && !isGiaovien) {
            return null;
          }

          if (section.title === 'Chương trình liên kết' && !isAdmin && !isGiamthi && !isGiaovien && !hasIc3View) {
            return null;
          }

          return (
            <div key={section.title} className="feature-section">
              <div className="feature-section-header">
                <span className="feature-section-icon">{section.icon}</span>
                <h3 className="feature-section-title">{section.title}</h3>
              </div>
              <div className="feature-grid">
                {section.items.map((item) => {
                  if (item.path === '/ic3-schedule' && !hasIc3View) {
                    return null;
                  }

                  if (item.roles && !item.roles.some(r => user?.role?.includes(r))) {
                    return null;
                  }
                  
                  if (!isVipAdmin && (item.path === '/teachers' || item.path === '/teacher-list')) {
                    return null;
                  }
                  
                  if (!isAdmin && !isGiamthi && (
                    item.path === '/add' || 
                    item.path === '/attendance' ||
                    item.path === '/extra-class-attendance' ||
                    item.path === '/class-sanitation'
                  )) {
                    return null;
                  }
                  if (!isAdmin && !isGiamthi && !isGiaovien && (
                    item.path === '/student-list'
                  )) {
                    return null;
                  }
                  if (!isAdmin && (
                    item.path === '/classes' || 
                    item.path === '/students' ||
                    item.path === '/extra-classes' ||
                    item.path === '/extra-class-students' ||
                    item.path === '/linked-subjects' ||
                    item.path === '/linked-class-students' ||
                    item.path === '/weekly-emulation'
                  )) {
                    return null;
                  }
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      className="feature-card"
                      onClick={() => navigate(item.path)}
                    >
                      <div
                        className="feature-icon-wrapper"
                        style={{
                          '--feat-tint': item.bg,
                          '--feat-rim': item.border,
                          '--feat-glow': item.shadow
                        }}
                      >
                        <Icon size={40} />
                      </div>
                      <span className="feature-card-label">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
