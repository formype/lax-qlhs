import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Megaphone, X, Clock, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  isAnnouncementTargetedToUser,
  listenToAnnouncements,
  fetchAnnouncementsOnce,
  markAnnouncementAsSeen
} from '../../lib/firebase';
import { Button } from './Button';

export function AnnouncementModal() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);

  useEffect(() => {
    if (!user?.id) {
      setAnnouncements([]);
      setDismissedIds([]);
      return;
    }

    setDismissedIds([]);

    // Immediate direct fetch on login + whenever app regains focus
    fetchAnnouncementsOnce().then((list) => {
      if (list.length > 0) {
        setAnnouncements(list);
      }
    });

    const unsubscribe = listenToAnnouncements((list) => {
      setAnnouncements(list);
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchAnnouncementsOnce().then((list) => {
          if (list.length > 0) {
            setAnnouncements(list);
          }
        });
      }
    };

    const handleLocalCreated = (e) => {
      const created = e?.detail;
      if (!created?.id) return;
      setAnnouncements((prev) => {
        if (prev.some((item) => item.id === created.id)) return prev;
        return [created, ...prev];
      });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('qlhs-announcement-created', handleLocalCreated);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('qlhs-announcement-created', handleLocalCreated);
    };
  }, [user?.id]);

  const unreadQueue = useMemo(() => {
    if (!user?.id || announcements.length === 0) return [];

    return announcements
      .filter((item) => {
        if (!isAnnouncementTargetedToUser(item, user)) return false;
        if (Array.isArray(item.seenBy) && item.seenBy.some((id) => String(id) === String(user.id))) {
          return false;
        }
        if (dismissedIds.includes(item.id)) return false;
        if (typeof window !== 'undefined' && localStorage.getItem(`qlhs_seen_ann_${item.id}_${user.id}`)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  }, [announcements, user, dismissedIds]);

  const currentAnnouncement = unreadQueue[0];
  if (!currentAnnouncement || !user?.id || typeof document === 'undefined') return null;

  const handleDismiss = async () => {
    const annId = currentAnnouncement.id;
    setDismissedIds((prev) => (prev.includes(annId) ? prev : [...prev, annId]));
    await markAnnouncementAsSeen(annId, user.id);
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    try {
      return new Date(timestamp).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return '';
    }
  };

  return createPortal(
    <div
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        backgroundColor: 'rgba(0, 0, 0, 0.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        className="modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-modal-title"
        style={{
          maxWidth: '460px',
          width: '100%',
          backgroundColor: 'var(--bg-card)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--primary-light)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                backgroundColor: 'var(--primary-color)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Megaphone size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: 'var(--primary-color)'
                  }}
                >
                  Thông báo từ Quản trị viên
                </span>
                {unreadQueue.length > 1 && (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '1px 7px',
                      borderRadius: '999px',
                      backgroundColor: 'var(--primary-color)',
                      color: '#ffffff'
                    }}
                  >
                    Còn {unreadQueue.length} tin
                  </span>
                )}
              </div>
              <h3
                id="announcement-modal-title"
                style={{
                  margin: '2px 0 0',
                  fontSize: '1.05rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  wordBreak: 'break-word'
                }}
              >
                {currentAnnouncement.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Đóng thông báo"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '18px 20px' }}>
          <div
            style={{
              fontSize: '0.94rem',
              lineHeight: 1.6,
              color: 'var(--text-primary)',
              whiteSpace: 'pre-line',
              wordBreak: 'break-word',
              maxHeight: '50vh',
              overflowY: 'auto'
            }}
          >
            {currentAnnouncement.content}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '16px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border-color)',
              fontSize: '0.78rem',
              color: 'var(--text-muted)'
            }}
          >
            <span>Người gửi: {currentAnnouncement.senderName || 'Quản trị viên'}</span>
            {currentAnnouncement.createdAt && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={13} />
                {formatTime(currentAnnouncement.createdAt)}
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            padding: '12px 20px 16px',
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          <Button onClick={handleDismiss} fullWidth>
            <CheckCircle2 size={18} />
            {unreadQueue.length > 1 ? 'Đã đọc & Xem tin tiếp theo' : 'Đã hiểu'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
