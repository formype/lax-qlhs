import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import { 
  School, 
  UserRoundPlus, 
  CalendarCheck, 
  FileWarning, 
  UsersRound, 
  ClipboardList, 
  CheckSquare, 
  BarChart2, 
  Coffee, 
  BookOpen, 
  GraduationCap, 
  Sparkles, 
  UserCheck, 
  Users,
  Trophy,
  Award,
  ClipboardCheck
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import './Features.css';

const FEATURE_SECTIONS = [
  {
    title: 'Nhập thông tin',
    icon: '📝',
    items: [
      {
        label: 'Nhập thông tin lớp',
        icon: School,
        color: '#0ea5e9',
        bg: 'rgba(14, 165, 233, 0.08)',
        border: 'rgba(14, 165, 233, 0.2)',
        shadow: 'rgba(14, 165, 233, 0.15)',
        path: '/classes'
      },
      {
        label: 'Nhập thông tin học sinh',
        icon: UserRoundPlus,
        color: '#8b5cf6',
        bg: 'rgba(139, 92, 246, 0.08)',
        border: 'rgba(139, 92, 246, 0.2)',
        shadow: 'rgba(139, 92, 246, 0.15)',
        path: '/students'
      },
      {
        label: 'Nhập thông tin giáo viên',
        icon: GraduationCap,
        color: '#ec4899',
        bg: 'rgba(236, 72, 153, 0.08)',
        border: 'rgba(236, 72, 153, 0.2)',
        shadow: 'rgba(236, 72, 153, 0.15)',
        path: '/teachers'
      },
      {
        label: 'Nhập thông tin vi phạm',
        icon: FileWarning,
        color: '#f59e0b',
        bg: 'rgba(245, 158, 11, 0.08)',
        border: 'rgba(245, 158, 11, 0.2)',
        shadow: 'rgba(245, 158, 11, 0.15)',
        path: '/add'
      },
      {
        label: 'Điểm danh',
        icon: CheckSquare,
        color: '#10b981',
        bg: 'rgba(16, 185, 129, 0.08)',
        border: 'rgba(16, 185, 129, 0.2)',
        shadow: 'rgba(16, 185, 129, 0.15)',
        path: '/attendance'
      },
      {
        label: 'Ghi nhận trong ngày',
        icon: BookOpen,
        color: '#f43f5e',
        bg: 'rgba(244, 63, 94, 0.08)',
        border: 'rgba(244, 63, 94, 0.2)',
        shadow: 'rgba(244, 63, 94, 0.15)',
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
        icon: UsersRound,
        color: '#6366f1',
        bg: 'rgba(99, 102, 241, 0.08)',
        border: 'rgba(99, 102, 241, 0.2)',
        shadow: 'rgba(99, 102, 241, 0.15)',
        path: '/student-list'
      },
      {
        label: 'Danh sách giáo viên',
        icon: GraduationCap,
        color: '#f43f5e',
        bg: 'rgba(244, 63, 94, 0.08)',
        border: 'rgba(244, 63, 94, 0.2)',
        shadow: 'rgba(244, 63, 94, 0.15)',
        path: '/teacher-list'
      },
      {
        label: 'Chuyên cần',
        icon: CalendarCheck,
        color: '#10b981',
        bg: 'rgba(16, 185, 129, 0.08)',
        border: 'rgba(16, 185, 129, 0.2)',
        shadow: 'rgba(16, 185, 129, 0.15)',
        path: '/attendance-search'
      },
      {
        label: 'Duyệt phép',
        icon: ClipboardCheck,
        color: '#059669',
        bg: 'rgba(5, 150, 105, 0.08)',
        border: 'rgba(5, 150, 105, 0.2)',
        shadow: 'rgba(5, 150, 105, 0.15)',
        path: '/leave-approval',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Theo dõi bán trú',
        icon: Coffee,
        color: '#8b5cf6',
        bg: 'rgba(139, 92, 246, 0.08)',
        border: 'rgba(139, 92, 246, 0.2)',
        shadow: 'rgba(139, 92, 246, 0.15)',
        path: '/boarding-attendance',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Danh sách vi phạm',
        icon: ClipboardList,
        color: '#ef4444',
        bg: 'rgba(239, 68, 68, 0.08)',
        border: 'rgba(239, 68, 68, 0.2)',
        shadow: 'rgba(239, 68, 68, 0.15)',
        path: '/search'
      },
      {
        label: 'Danh sách ghi nhận',
        icon: BookOpen,
        color: '#f43f5e',
        bg: 'rgba(244, 63, 94, 0.08)',
        border: 'rgba(244, 63, 94, 0.2)',
        shadow: 'rgba(244, 63, 94, 0.15)',
        path: '/daily-log-list',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Thống kê',
        icon: BarChart2,
        color: '#f97316',
        bg: 'rgba(249, 115, 22, 0.08)',
        border: 'rgba(249, 115, 22, 0.2)',
        shadow: 'rgba(249, 115, 22, 0.15)',
        path: '/statistics'
      },
    ]
  },
  {
    title: 'Ngoại khóa',
    icon: '🎯',
    items: [
      {
        label: 'Nhập thông tin lớp ngoại khóa',
        icon: Sparkles,
        color: '#8b5cf6',
        bg: 'rgba(139, 92, 246, 0.08)',
        border: 'rgba(139, 92, 246, 0.2)',
        shadow: 'rgba(139, 92, 246, 0.15)',
        path: '/extra-classes',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Nhập thông tin học sinh ngoại khóa',
        icon: UserCheck,
        color: '#10b981',
        bg: 'rgba(16, 185, 129, 0.08)',
        border: 'rgba(16, 185, 129, 0.2)',
        shadow: 'rgba(16, 185, 129, 0.15)',
        path: '/extra-class-students',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Điểm danh ngoại khóa',
        icon: CheckSquare,
        color: '#0ea5e9',
        bg: 'rgba(14, 165, 233, 0.08)',
        border: 'rgba(14, 165, 233, 0.2)',
        shadow: 'rgba(14, 165, 233, 0.15)',
        path: '/extra-class-attendance',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Danh sách học sinh ngoại khóa',
        icon: Users,
        color: '#f59e0b',
        bg: 'rgba(245, 158, 11, 0.08)',
        border: 'rgba(245, 158, 11, 0.2)',
        shadow: 'rgba(245, 158, 11, 0.15)',
        path: '/extra-class-student-list',
        roles: ['admin', 'vip-admin', 'giamthi', 'giaovien']
      },
      {
        label: 'Theo dõi ngoại khóa',
        icon: CalendarCheck,
        color: '#ec4899',
        bg: 'rgba(236, 72, 153, 0.08)',
        border: 'rgba(236, 72, 153, 0.2)',
        shadow: 'rgba(236, 72, 153, 0.15)',
        path: '/extra-class-tracking',
        roles: ['admin', 'vip-admin', 'giamthi']
      }
    ]
  },
  {
    title: 'Liên đội',
    icon: '🚩',
    items: [
      {
        label: 'Chấm vệ sinh lớp',
        icon: Sparkles,
        color: '#06b6d4',
        bg: 'rgba(6, 182, 212, 0.08)',
        border: 'rgba(6, 182, 212, 0.2)',
        shadow: 'rgba(6, 182, 212, 0.15)',
        path: '/class-sanitation',
        roles: ['admin', 'vip-admin', 'giamthi']
      },
      {
        label: 'Tính thi đua tuần',
        icon: Trophy,
        color: '#f59e0b',
        bg: 'rgba(245, 158, 11, 0.08)',
        border: 'rgba(245, 158, 11, 0.2)',
        shadow: 'rgba(245, 158, 11, 0.15)',
        path: '/weekly-emulation',
        roles: ['admin', 'vip-admin']
      },
      {
        label: 'Theo dõi thi đua tuần',
        icon: Award,
        color: '#10b981',
        bg: 'rgba(16, 185, 129, 0.08)',
        border: 'rgba(16, 185, 129, 0.2)',
        shadow: 'rgba(16, 185, 129, 0.15)',
        path: '/weekly-emulation-tracking'
      }
    ]
  }
];

export function Features() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <>
      <Header title="Tính năng" />
      <div className="features-content">
        {FEATURE_SECTIONS.map((section) => {
          const isAdmin = user?.role?.includes('admin') || user?.role?.includes('vip-admin');
          const isVipAdmin = user?.role?.includes('vip-admin');
          const isGiamthi = user?.role?.includes('giamthi');
          const isGiaovien = user?.role?.includes('giaovien');

          if (section.title === 'Nhập thông tin' && !isAdmin && !isGiamthi) {
            return null;
          }

          if (section.title === 'Ngoại khóa' && !isAdmin && !isGiamthi && !isGiaovien) {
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
                          backgroundColor: item.bg,
                          borderColor: item.border,
                          boxShadow: `0 6px 16px -4px ${item.shadow}`
                        }}
                      >
                        <Icon size={26} color={item.color} strokeWidth={1.7} />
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
