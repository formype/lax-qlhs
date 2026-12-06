import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Megaphone,
  Send,
  Users,
  UserCheck,
  Shield,
  Search,
  Trash2,
  Eye,
  Clock,
  CheckSquare,
  Square,
  ArrowLeft
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchUsers,
  listenToAnnouncements
} from '../lib/firebase';

const ROLE_OPTIONS = [
  { id: 'admin', label: 'Admin (Quản trị viên)' },
  { id: 'giamthi', label: 'Giám thị' },
  { id: 'giaovien', label: 'Giáo viên' }
];

const formatRoleLabels = (roles) => {
  if (!Array.isArray(roles) || roles.length === 0) return 'Người dùng';
  return roles
    .map((r) => {
      if (r === 'vip-admin') return 'VIP Admin';
      if (r === 'admin') return 'Admin';
      if (r === 'giamthi') return 'Giám thị';
      if (r === 'giaovien') return 'Giáo viên';
      return r;
    })
    .join(', ');
};

export function ManageNotifications() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetType, setTargetType] = useState('all'); // 'all' | 'roles' | 'users'
  const [targetRoles, setTargetRoles] = useState(['giaovien']);
  const [targetUserIds, setTargetUserIds] = useState([]);
  const [userSearch, setUserSearch] = useState('');

  const [usersList, setUsersList] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [announcements, setAnnouncements] = useState([]);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');
  const [expandedSeenId, setExpandedSeenId] = useState(null);

  const isAdmin = Boolean(user && (user.role?.includes('admin') || user.role?.includes('vip-admin')));

  useEffect(() => {
    if (!isAdmin) {
      alert('Chỉ tài khoản Admin mới có quyền truy cập trang Quản lý thông báo.');
      navigate('/', { replace: true });
      return;
    }

    fetchUsers().then((list) => {
      const sorted = [...list].sort((a, b) => (a.fullName || '').localeCompare(b.fullName || '', 'vi'));
      setUsersList(sorted);
      setLoadingUsers(false);
    });

    const unsubscribe = listenToAnnouncements((list) => {
      setAnnouncements(list);
    });

    return () => {
      unsubscribe();
    };
  }, [isAdmin, navigate]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter((u) => {
      const name = (u.fullName || '').toLowerCase();
      const uname = (u.username || '').toLowerCase();
      const roleText = formatRoleLabels(u.role).toLowerCase();
      return name.includes(q) || uname.includes(q) || roleText.includes(q);
    });
  }, [usersList, userSearch]);

  const userNameMap = useMemo(() => {
    const map = {};
    usersList.forEach((u) => {
      map[u.id] = u.fullName ? `${u.fullName} (${u.username || formatRoleLabels(u.role)})` : (u.username || u.id);
    });
    return map;
  }, [usersList]);

  const toggleRoleOption = (roleId) => {
    setTargetRoles((prev) =>
      prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]
    );
  };

  const toggleUserSelection = (userId) => {
    setTargetUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredUsers.map((u) => u.id);
    setTargetUserIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleClearSelection = () => {
    setTargetUserIds([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề thông báo.');
      return;
    }
    if (!content.trim()) {
      setFormError('Vui lòng nhập nội dung thông báo.');
      return;
    }
    if (targetType === 'roles' && targetRoles.length === 0) {
      setFormError('Vui lòng chọn ít nhất một loại tài khoản nhận thông báo.');
      return;
    }
    if (targetType === 'users' && targetUserIds.length === 0) {
      setFormError('Vui lòng chọn ít nhất một cá nhân nhận thông báo.');
      return;
    }

    setSending(true);
    const res = await createAnnouncement({
      title,
      content,
      targetType,
      targetRoles,
      targetUserIds,
      senderId: user.id,
      senderName: user.fullName || user.username || 'Quản trị viên'
    });
    setSending(false);

    if (res.success) {
      setTitle('');
      setContent('');
      if (targetType === 'users') {
        setTargetUserIds([]);
      }
    } else {
      setFormError('Gửi thông báo thất bại: ' + (res.error || 'Lỗi không xác định'));
    }
  };

  const handleDelete = async (annId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa thông báo này không?')) return;
    const res = await deleteAnnouncement(annId);
    if (!res.success) {
      alert('Không thể xóa thông báo.');
    }
  };

  const describeTarget = (ann) => {
    if (ann.targetType === 'all') {
      return 'Tất cả (Admin, Giám thị, Giáo viên)';
    }
    if (ann.targetType === 'roles') {
      const names = (ann.targetRoles || []).map((r) => {
        if (r === 'admin') return 'Admin';
        if (r === 'giamthi') return 'Giám thị';
        if (r === 'giaovien') return 'Giáo viên';
        return r;
      });
      return `Nhóm: ${names.join(', ')}`;
    }
    if (ann.targetType === 'users') {
      const ids = ann.targetUserIds || [];
      const previewNames = ids.slice(0, 3).map((id) => userNameMap[id] || id);
      const extra = ids.length > 3 ? ` và ${ids.length - 3} người khác` : '';
      return `Cá nhân (${ids.length}): ${previewNames.join(', ')}${extra}`;
    }
    return 'Không xác định';
  };

  const formatDateTime = (ts) => {
    if (!ts) return '';
    return new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  if (!isAdmin) return null;

  return (
    <>
      <Header title="Quản lý thông báo" />
      <div className="page-wrapper" style={{ padding: '16px', paddingBottom: '100px', maxWidth: '880px', margin: '0 auto' }}>
        <div style={{ marginBottom: '12px' }}>
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/settings')}>
            <ArrowLeft size={15} /> Quay lại Cài đặt
          </Button>
        </div>
        <Card className="mb-4">
          <CardBody>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
              <Megaphone size={22} className="text-primary" />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Soạn thông báo mới</h3>
                <p className="text-xs text-muted" style={{ margin: 0, marginTop: '2px' }}>
                  Hiển thị hộp thoại thông báo trong app 1 lần duy nhất cho mỗi tài khoản nhận khi đăng nhập
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex-col gap-3">
              <div className="input-group">
                <label className="input-label">Tiêu đề thông báo *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Nhập tiêu đề thông báo..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={140}
                />
              </div>

              <div className="input-group">
                <label className="input-label">Nội dung thông báo *</label>
                <textarea
                  className="input-field"
                  rows={4}
                  placeholder="Nhập nội dung chi tiết muốn gửi đến người dùng..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  style={{ resize: 'vertical', minHeight: '96px', paddingTop: '10px' }}
                />
              </div>

              <div className="input-group">
                <label className="input-label">Đối tượng nhận thông báo</label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '8px'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setTargetType('all')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: `2px solid ${targetType === 'all' ? 'var(--primary-color)' : 'var(--border-color)'}`,
                      background: targetType === 'all' ? 'var(--primary-light)' : 'var(--bg-app)',
                      color: targetType === 'all' ? 'var(--primary-color)' : 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.86rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Users size={16} /> Tất cả tài khoản
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetType('roles')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: `2px solid ${targetType === 'roles' ? 'var(--primary-color)' : 'var(--border-color)'}`,
                      background: targetType === 'roles' ? 'var(--primary-light)' : 'var(--bg-app)',
                      color: targetType === 'roles' ? 'var(--primary-color)' : 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.86rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Shield size={16} /> Theo loại tài khoản
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetType('users')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: `2px solid ${targetType === 'users' ? 'var(--primary-color)' : 'var(--border-color)'}`,
                      background: targetType === 'users' ? 'var(--primary-light)' : 'var(--bg-app)',
                      color: targetType === 'users' ? 'var(--primary-color)' : 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.86rem',
                      cursor: 'pointer'
                    }}
                  >
                    <UserCheck size={16} /> Cá nhân chỉ định
                  </button>
                </div>
              </div>

              {targetType === 'roles' && (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-app)'
                  }}
                >
                  <p className="text-xs text-muted" style={{ margin: '0 0 8px' }}>
                    Chọn loại tài khoản sẽ nhận thông báo:
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {ROLE_OPTIONS.map((roleOpt) => {
                      const checked = targetRoles.includes(roleOpt.id);
                      return (
                        <label
                          key={roleOpt.id}
                          onClick={() => toggleRoleOption(roleOpt.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 12px',
                            borderRadius: 'var(--radius-sm)',
                            border: `1px solid ${checked ? 'var(--primary-color)' : 'var(--border-color)'}`,
                            background: checked ? 'var(--primary-light)' : 'var(--bg-card)',
                            cursor: 'pointer',
                            fontSize: '0.86rem',
                            fontWeight: 500
                          }}
                        >
                          {checked ? (
                            <CheckSquare size={16} className="text-primary" />
                          ) : (
                            <Square size={16} className="text-muted" />
                          )}
                          <span>{roleOpt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {targetType === 'users' && (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-app)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <span className="text-sm" style={{ fontWeight: 600 }}>
                      Đã chọn: {targetUserIds.length} tài khoản
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <Button type="button" size="sm" variant="secondary" onClick={handleSelectAllFiltered}>
                        Chọn tất cả ({filteredUsers.length})
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={handleClearSelection}>
                        Bỏ chọn
                      </Button>
                    </div>
                  </div>

                  <div style={{ position: 'relative' }}>
                    <Search
                      size={16}
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)'
                      }}
                    />
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Tìm theo tên, tài khoản hoặc vai trò..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      style={{ paddingLeft: '34px' }}
                    />
                  </div>

                  <div
                    style={{
                      maxHeight: '220px',
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    {loadingUsers ? (
                      <p className="text-sm text-muted" style={{ padding: '8px' }}>
                        Đang tải danh sách tài khoản...
                      </p>
                    ) : filteredUsers.length === 0 ? (
                      <p className="text-sm text-muted" style={{ padding: '8px' }}>
                        Không tìm thấy tài khoản phù hợp.
                      </p>
                    ) : (
                      filteredUsers.map((u) => {
                        const checked = targetUserIds.includes(u.id);
                        return (
                          <div
                            key={u.id}
                            onClick={() => toggleUserSelection(u.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              padding: '8px 10px',
                              borderRadius: 'var(--radius-sm)',
                              border: `1px solid ${checked ? 'var(--primary-color)' : 'var(--border-color)'}`,
                              background: checked ? 'var(--primary-light)' : 'var(--bg-card)',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                              {checked ? (
                                <CheckSquare size={16} className="text-primary" style={{ flexShrink: 0 }} />
                              ) : (
                                <Square size={16} className="text-muted" style={{ flexShrink: 0 }} />
                              )}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {u.fullName}
                                </div>
                                <div className="text-xs text-muted">
                                  {u.username ? `@${u.username} • ` : ''}
                                  {formatRoleLabels(u.role)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {formError && (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--danger-bg)',
                    color: 'var(--danger)',
                    fontSize: '0.84rem',
                    fontWeight: 500
                  }}
                >
                  {formError}
                </div>
              )}

              <Button type="submit" disabled={sending} fullWidth className="mt-2">
                <Send size={16} />
                {sending ? 'Đang gửi thông báo...' : 'Gửi thông báo'}
              </Button>
            </form>
          </CardBody>
        </Card>

        <h4 className="settings-group-title" style={{ marginBottom: '10px' }}>
          Lịch sử thông báo đã gửi ({announcements.length})
        </h4>

        {announcements.length === 0 ? (
          <Card>
            <CardBody>
              <p className="text-sm text-muted" style={{ margin: 0, textAlign: 'center' }}>
                Chưa có thông báo nào được gửi.
              </p>
            </CardBody>
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {announcements.map((ann) => {
              const seenList = Array.isArray(ann.seenBy) ? ann.seenBy : [];
              const isExpanded = expandedSeenId === ann.id;
              return (
                <Card key={ann.id}>
                  <CardBody>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, wordBreak: 'break-word' }}>
                          {ann.title}
                        </h4>
                        <p
                          style={{
                            margin: '6px 0 10px',
                            fontSize: '0.88rem',
                            color: 'var(--text-secondary)',
                            whiteSpace: 'pre-line',
                            wordBreak: 'break-word'
                          }}
                        >
                          {ann.content}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(ann.id)}
                        title="Xóa thông báo"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--danger)',
                          cursor: 'pointer',
                          padding: '6px',
                          borderRadius: '8px',
                          flexShrink: 0
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        paddingTop: '10px',
                        borderTop: '1px solid var(--border-color)',
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)'
                      }}
                    >
                      <span style={{ fontWeight: 600, color: 'var(--primary-color)' }}>
                        {describeTarget(ann)}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <button
                          type="button"
                          onClick={() => setExpandedSeenId(isExpanded ? null : ann.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'var(--bg-app)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '999px',
                            padding: '2px 8px',
                            fontSize: '0.76rem',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer'
                          }}
                        >
                          <Eye size={13} /> Đã xem: {seenList.length}
                        </button>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={13} /> {formatDateTime(ann.createdAt)}
                        </span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div
                        style={{
                          marginTop: '10px',
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-app)',
                          fontSize: '0.78rem',
                          color: 'var(--text-secondary)'
                        }}
                      >
                        {seenList.length === 0 ? (
                          <span>Chưa có tài khoản nào xem thông báo này.</span>
                        ) : (
                          <span>
                            <strong>Tài khoản đã xem:</strong>{' '}
                            {seenList.map((uid) => userNameMap[uid] || uid).join(', ')}
                          </span>
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
