import React, { useState, useEffect, useMemo } from 'react';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { useAuth } from '../contexts/AuthContext';
import {
  getAttendanceHistory,
  fetchStudents,
  approveAttendancePendingRequest,
  rejectAttendancePendingRequest,
  createNotification,
  isStudentDroppedOut
} from '../lib/firebase';
import { ProofImagePreview, ABSENCE_REASONS } from '../components/ui/ProofImagePreview';
import { format, parseISO } from 'date-fns';
import {
  ClipboardCheck,
  Clock,
  CheckCircle,
  XCircle,
  User,
  Calendar,
  RefreshCw,
  Search
} from 'lucide-react';
import './Search.css';

const REJECT_SUGGESTIONS = [
  'Minh chứng mờ, không rõ',
  'Minh chứng chưa hợp lệ',
  'Thiếu giấy xác nhận / chữ ký',
  'Sai ngày hoặc buổi nghỉ'
];

export function LeaveApproval() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending'); // pending | rejected
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // all | kp_to_p | reason_to_sick

  const [approvedReasons, setApprovedReasons] = useState({});
  const [rejectReasons, setRejectReasons] = useState({});
  const [rejectErrors, setRejectErrors] = useState({});
  const [processingId, setProcessingId] = useState(null);

  const isAdminOrVip = user?.role?.includes('admin') || user?.role?.includes('vip-admin');

  const loadRequests = async () => {
    setLoading(true);
    try {
      const [history, studentsData] = await Promise.all([
        getAttendanceHistory(90),
        fetchStudents()
      ]);

      const studentMap = {};
      (studentsData || []).forEach(s => {
        studentMap[s.id] = s;
      });

      const list = [];
      (history || []).forEach(att => {
        if (!att.pendingRequests || typeof att.pendingRequests !== 'object') return;
        Object.keys(att.pendingRequests).forEach(studentId => {
          const req = att.pendingRequests[studentId];
          if (!req || !req.status) return;
          const student = studentMap[studentId];
          if (!student) return;

          list.push({
            id: `${att.id}_${studentId}`,
            attDocId: att.id,
            date: att.date,
            session: att.session || 'Sáng',
            className: att.className,
            studentId,
            hoten: student.hoten || '',
            mahs: student.mahs || '',
            isDroppedOut: isStudentDroppedOut(student),
            currentStatus: att.records ? att.records[studentId] : req.currentStatus,
            currentReason: att.reasons ? att.reasons[studentId] : req.currentReason,
            pendingRequest: req
          });
        });
      });

      list.sort((a, b) => (b.pendingRequest.requestedAt || 0) - (a.pendingRequest.requestedAt || 0));
      setRequests(list);

      const initialReasons = {};
      list.forEach(item => {
        initialReasons[item.id] = item.pendingRequest.requestedReason || 'Việc riêng';
      });
      setApprovedReasons(prev => ({ ...initialReasons, ...prev }));
    } catch (err) {
      console.error('Lỗi tải danh sách duyệt phép:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
    const handleExternalUpdate = () => loadRequests();
    window.addEventListener('attendance-updated', handleExternalUpdate);
    return () => window.removeEventListener('attendance-updated', handleExternalUpdate);
  }, []);

  const formatDateVN = (dateStr) => {
    if (!dateStr) return '';
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy');
    } catch {
      return dateStr;
    }
  };

  const formatTimestamp = (ts) => {
    if (!ts) return '';
    try {
      const d = ts.toDate ? ts.toDate() : (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts));
      return format(d, 'HH:mm dd/MM/yyyy');
    } catch {
      return '';
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let rejected = 0;
    requests.forEach(r => {
      if (r.pendingRequest.status === 'pending') pending++;
      else if (r.pendingRequest.status === 'rejected') rejected++;
    });
    return { pending, rejected };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    return requests.filter(item => {
      if (item.pendingRequest.status !== activeTab) return false;
      if (typeFilter !== 'all' && item.pendingRequest.requestType !== typeFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchName = (item.hoten || '').toLowerCase().includes(q);
        const matchId = (item.mahs || '').toLowerCase().includes(q);
        const matchClass = (item.className || '').toLowerCase().includes(q);
        const matchReq = (item.pendingRequest.requestedBy || '').toLowerCase().includes(q);
        if (!matchName && !matchId && !matchClass && !matchReq) return false;
      }
      return true;
    });
  }, [requests, activeTab, typeFilter, searchTerm]);

  const handleApprove = async (item) => {
    if (!isAdminOrVip || item.isDroppedOut) return;
    setProcessingId(item.id);
    const adminName = user?.fullName || user?.username || 'Admin';
    const req = item.pendingRequest;
    const finalReason = approvedReasons[item.id] || req.requestedReason || 'Việc riêng';
    const finalProof = req.proofImage || null;

    const result = await approveAttendancePendingRequest({
      date: item.date,
      session: item.session,
      className: item.className,
      studentId: item.studentId,
      approvedStatus: req.requestedStatus || 'absent_p',
      approvedReason: finalReason,
      proofImage: finalProof,
      approvedBy: adminName
    });

    if (result.success) {
      const dateVN = formatDateVN(item.date);
      const actionDesc = req.requestType === 'reason_to_sick'
        ? `thay đổi lý do nghỉ (${req.currentReason || 'Việc riêng'} → ${finalReason})`
        : `duyệt phép (Không phép → Có phép, Lý do: ${finalReason})`;

      await createNotification(
        `Admin ${adminName} đã duyệt phép thành công (${actionDesc}) cho học sinh ${item.hoten} lớp ${item.className} (Ngày ${dateVN} - Buổi ${item.session}).`,
        [],
        [item.className],
        {
          type: 'attendance_review_result',
          reviewOutcome: 'approved',
          recordId: item.id,
          studentName: item.hoten,
          className: item.className,
          status: 'absent_p',
          reason: finalReason,
          date: item.date,
          session: item.session,
          proofImage: finalProof,
          updatedBy: adminName
        }
      );

      window.dispatchEvent(new CustomEvent('attendance-updated'));
      await loadRequests();
    } else {
      alert('Duyệt phép thất bại: ' + result.error);
    }
    setProcessingId(null);
  };

  const handleReject = async (item) => {
    if (!isAdminOrVip || item.isDroppedOut) return;
    const reasonText = (rejectReasons[item.id] || '').trim();
    if (!reasonText) {
      setRejectErrors(prev => ({
        ...prev,
        [item.id]: 'Vui lòng nhập lý do từ chối duyệt phép để thông báo cho giáo viên biết.'
      }));
      return;
    }
    setRejectErrors(prev => ({ ...prev, [item.id]: '' }));

    setProcessingId(item.id);
    const adminName = user?.fullName || user?.username || 'Admin';
    const req = item.pendingRequest;

    const result = await rejectAttendancePendingRequest({
      date: item.date,
      session: item.session,
      className: item.className,
      studentId: item.studentId,
      rejectedBy: adminName,
      rejectReason: reasonText
    });

    if (result.success) {
      const dateVN = formatDateVN(item.date);
      await createNotification(
        `Admin ${adminName} đã từ chối duyệt phép cho học sinh ${item.hoten} lớp ${item.className} (Ngày ${dateVN} - Buổi ${item.session}). Lý do: ${reasonText}`,
        [],
        [item.className],
        {
          type: 'attendance_review_result',
          reviewOutcome: 'rejected',
          recordId: item.id,
          studentName: item.hoten,
          className: item.className,
          status: item.currentStatus || 'absent_kp',
          reason: reasonText,
          date: item.date,
          session: item.session,
          proofImage: req.proofImage || null,
          updatedBy: adminName
        }
      );

      window.dispatchEvent(new CustomEvent('attendance-updated'));
      await loadRequests();
    } else {
      alert('Thao tác thất bại: ' + result.error);
    }
    setProcessingId(null);
  };

  return (
    <>
      <Header title="Duyệt phép" />
      <div className="search-content" style={{ maxWidth: '900px', margin: '0 auto', paddingBottom: '32px' }}>
        {/* Filter & Tabs Card */}
        <Card>
          <CardBody>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('pending')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: activeTab === 'pending' ? '1.5px solid #f59e0b' : '1px solid var(--border-color)',
                    background: activeTab === 'pending' ? 'rgba(245, 158, 11, 0.12)' : 'var(--card-bg)',
                    color: activeTab === 'pending' ? '#b45309' : 'var(--text-secondary)',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer'
                  }}
                >
                  <Clock size={16} /> Chờ duyệt ({counts.pending})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('rejected')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: activeTab === 'rejected' ? '1.5px solid #ef4444' : '1px solid var(--border-color)',
                    background: activeTab === 'rejected' ? 'rgba(239, 68, 68, 0.1)' : 'var(--card-bg)',
                    color: activeTab === 'rejected' ? '#dc2626' : 'var(--text-secondary)',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer'
                  }}
                >
                  <XCircle size={16} /> Đã từ chối ({counts.rejected})
                </button>
              </div>

              <Button variant="secondary" size="sm" onClick={loadRequests} disabled={loading}>
                <RefreshCw size={15} className={loading ? 'animate-spin mr-1' : 'mr-1'} /> Làm mới
              </Button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <Input
                  placeholder="Tìm tên HS, mã HS, lớp, người gửi..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '36px', marginBottom: 0 }}
                />
              </div>
              <Select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'Tất cả loại yêu cầu' },
                  { value: 'kp_to_p', label: 'Duyệt phép (Không phép → Có phép)' },
                  { value: 'reason_to_sick', label: 'Đổi lý do (Việc riêng → Bệnh)' }
                ]}
                style={{ marginBottom: 0 }}
              />
            </div>
          </CardBody>
        </Card>

        {/* Request List */}
        {loading ? (
          <Card>
            <CardBody>
              <p className="text-center text-muted py-8">Đang tải danh sách yêu cầu duyệt phép...</p>
            </CardBody>
          </Card>
        ) : filteredRequests.length === 0 ? (
          <Card>
            <CardBody>
              <div className="text-center py-8 text-muted">
                <ClipboardCheck size={42} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
                <p style={{ margin: 0, fontWeight: 500 }}>
                  {activeTab === 'pending'
                    ? 'Hiện không có yêu cầu duyệt phép nào đang chờ xử lý.'
                    : 'Không có trường hợp nào bị từ chối.'}
                </p>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {filteredRequests.map((item) => {
              const req = item.pendingRequest;
              const isPending = req.status === 'pending';
              const isSickChange = req.requestType === 'reason_to_sick';
              const isProcessing = processingId === item.id;

              return (
                <Card key={item.id}>
                  <CardBody>
                    {/* Top Row: Student + Badge */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid var(--border-color)' }}>
                      <div>
                        <div style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          <span style={item.isDroppedOut ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>{item.hoten}</span>{' '}
                          <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>(#{item.mahs})</span>
                          {item.isDroppedOut && (
                            <span style={{ marginLeft: '6px', padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626' }}>
                              Nghỉ bỏ học
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '4px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          <span className="class-badge-modern table-badge">Lớp {item.className}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Calendar size={14} /> {formatDateVN(item.date)} • Buổi {item.session}
                          </span>
                        </div>
                      </div>

                      <span
                        style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          background: isSickChange ? 'rgba(59, 130, 246, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                          color: isSickChange ? '#2563eb' : '#b45309'
                        }}
                      >
                        {isSickChange ? 'Giám thị đổi phép: Việc riêng → Bệnh' : 'Duyệt phép: Không phép → Có phép'}
                      </span>
                    </div>

                    {/* Details */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px', marginTop: '12px', fontSize: '0.88rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={15} color="var(--text-muted)" />
                        <span className="text-muted">Người đề nghị:</span>
                        <strong style={{ color: 'var(--text-primary)' }}>{req.requestedBy}</strong>
                        <span className="text-muted">({req.requestedByRole || 'Cán bộ'})</span>
                        {req.requestedAt && (
                          <span className="text-xs text-muted">• {formatTimestamp(req.requestedAt)}</span>
                        )}
                      </div>

                      <div>
                        <span className="text-muted">Nội dung yêu cầu: </span>
                        {isSickChange ? (
                          <span className="font-semibold" style={{ color: '#2563eb' }}>
                            Vắng có phép ({req.currentReason || 'Việc riêng'}) → Vắng có phép ({req.requestedReason})
                          </span>
                        ) : (
                          <span className="font-semibold" style={{ color: '#059669' }}>
                            Vắng không phép → Vắng có phép ({req.requestedReason})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Proof Thumbnail + File Link */}
                    {req.proofImage && (
                      <div style={{ marginTop: '12px', padding: '10px', borderRadius: '10px', background: 'rgba(0, 0, 0, 0.02)', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                        <div className="text-xs font-semibold text-muted mb-1">Ảnh minh chứng đính kèm:</div>
                        <ProofImagePreview url={req.proofImage} localPreview={null} labelText="Mở file minh chứng" />
                      </div>
                    )}

                    {/* Rejected info banner */}
                    {!isPending && (
                      <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#b91c1c', fontSize: '0.86rem' }}>
                        <div><strong>Đã từ chối bởi:</strong> {req.reviewedBy || 'Admin'} {req.reviewedAt ? `(${formatTimestamp(req.reviewedAt)})` : ''}</div>
                        <div style={{ marginTop: '4px' }}><strong>Lý do từ chối:</strong> {req.rejectReason || 'Minh chứng chưa phù hợp'}</div>
                      </div>
                    )}

                    {/* Admin Controls */}
                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <label className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                          Lý do nghỉ khi duyệt:
                        </label>
                        <select
                          className="input-select text-sm p-1"
                          style={{ width: 'auto', minWidth: '180px' }}
                          value={approvedReasons[item.id] || req.requestedReason || 'Việc riêng'}
                          onChange={(e) => setApprovedReasons(prev => ({ ...prev, [item.id]: e.target.value }))}
                          disabled={isProcessing}
                        >
                          {ABSENCE_REASONS.map(r => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </div>

                      {isPending && (
                        <div>
                          <label className="text-sm font-semibold block mb-1" style={{ color: 'var(--text-primary)' }}>
                            Lý do từ chối <span className="text-xs font-normal text-muted">(nhập để thông báo cho giáo viên nếu từ chối duyệt phép):</span>
                          </label>
                          <Input
                            placeholder="Ví dụ: Ảnh minh chứng bị mờ, chưa có xác nhận..."
                            value={rejectReasons[item.id] || ''}
                            onChange={(e) => {
                              setRejectReasons(prev => ({ ...prev, [item.id]: e.target.value }));
                              if (rejectErrors[item.id]) {
                                setRejectErrors(prev => ({ ...prev, [item.id]: '' }));
                              }
                            }}
                            disabled={isProcessing}
                            style={{ marginBottom: '6px' }}
                          />
                          {rejectErrors[item.id] && (
                            <div className="mb-2 p-2 rounded text-xs font-medium" style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#dc2626' }}>
                              {rejectErrors[item.id]}
                            </div>
                          )}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {REJECT_SUGGESTIONS.map(sugg => (
                              <button
                                key={sugg}
                                type="button"
                                onClick={() => {
                                  setRejectReasons(prev => ({ ...prev, [item.id]: sugg }));
                                  setRejectErrors(prev => ({ ...prev, [item.id]: '' }));
                                }}
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '3px 8px',
                                  borderRadius: '999px',
                                  border: '1px solid var(--border-color)',
                                  background: 'var(--card-bg)',
                                  color: 'var(--text-secondary)',
                                  cursor: 'pointer'
                                }}
                              >
                                + {sugg}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: '4px' }}>
                        {item.isDroppedOut ? (
                          <span className="text-xs font-semibold" style={{ color: '#dc2626' }}>
                            Học sinh đã nghỉ bỏ học — không thể tương tác duyệt phép.
                          </span>
                        ) : (
                          <>
                            {isPending && (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => handleReject(item)}
                                disabled={isProcessing}
                              >
                                <XCircle size={15} className="mr-1" />
                                {isProcessing ? 'Đang xử lý...' : 'Từ chối duyệt phép'}
                              </Button>
                            )}
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleApprove(item)}
                              disabled={isProcessing}
                            >
                              <CheckCircle size={15} className="mr-1" />
                              {isProcessing ? 'Đang xử lý...' : (isPending ? 'Đồng ý duyệt phép' : 'Duyệt lại phép')}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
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
