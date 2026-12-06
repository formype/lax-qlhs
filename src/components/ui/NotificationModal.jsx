import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, User, Calendar, Info, Camera, Clock, CheckCircle, XCircle, ExternalLink } from 'lucide-react';
import { Card, CardBody } from './Card';
import { Button } from './Button';
import { useAuth } from '../../contexts/AuthContext';
import { ProofImagePreview, ABSENCE_REASONS } from './ProofImagePreview';
import {
  getAttendanceForDateClass,
  approveAttendancePendingRequest,
  rejectAttendancePendingRequest,
  createNotification,
  getStudentByCode,
  confirmStudentDropout,
  isStudentDroppedOut
} from '../../lib/firebase';

export function NotificationModal({ isOpen, onClose, notification }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [livePending, setLivePending] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [liveResolvedState, setLiveResolvedState] = useState(null); // null | 'approved_in_db' | 'rejected_in_db'
  const [selectedReason, setSelectedReason] = useState('Việc riêng');
  const [processing, setProcessing] = useState(false);
  const [dropoutConfirmed, setDropoutConfirmed] = useState(false);

  const isAdminOrVip = user?.role?.includes('admin') || user?.role?.includes('vip-admin');
  const data = notification?.data || {};
  const isPendingApproval = data.type === 'attendance_pending_approval';
  const isDropoutRequest = data.type === 'student_dropout_request';
  const isAttendance =
    data.type === 'attendance_approval' ||
    data.type === 'attendance_absence' ||
    data.type === 'attendance_review_result' ||
    isPendingApproval;
  const isClassAttendance = data.type === 'attendance_class';
  const isExtraClassAbsence = data.type === 'extra_class_absence';
  const isViolation = data.type === 'violation';

  useEffect(() => {
    let cancelled = false;
    const loadLiveState = async () => {
      if (!isOpen || !isPendingApproval || !data.date || !data.session || !data.className || !data.studentId) {
        setLivePending(null);
        setLiveResolvedState(null);
        return;
      }

      setLoadingStatus(true);
      setLiveResolvedState(null);
      setSelectedReason(data.requestedReason || data.reason || 'Việc riêng');

      try {
        const docData = await getAttendanceForDateClass(data.date, data.session, data.className);
        if (cancelled) return;

        const req = docData?.pendingRequests?.[data.studentId];
        if (req && req.status === 'pending') {
          setLivePending(req);
          setSelectedReason(req.requestedReason || data.requestedReason || 'Việc riêng');
        } else if (req && req.status === 'rejected') {
          setLivePending(req);
          setLiveResolvedState('rejected_in_db');
        } else {
          setLivePending(null);
          setLiveResolvedState('approved_in_db');
        }
      } catch (err) {
        console.error('Lỗi tải trạng thái duyệt phép:', err);
      } finally {
        if (!cancelled) setLoadingStatus(false);
      }
    };

    loadLiveState();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isPendingApproval, data.date, data.session, data.className, data.studentId, data.requestedReason, data.reason]);

  useEffect(() => {
    let cancelled = false;
    const checkDropoutState = async () => {
      if (!isOpen || !isDropoutRequest || !data.studentMahs) {
        setDropoutConfirmed(false);
        return;
      }
      try {
        const res = await getStudentByCode(data.studentMahs);
        if (!cancelled && res.success && res.data) {
          setDropoutConfirmed(isStudentDroppedOut(res.data));
        }
      } catch (err) {
        console.error('Lỗi kiểm tra trạng thái học sinh:', err);
      }
    };
    checkDropoutState();
    return () => { cancelled = true; };
  }, [isOpen, isDropoutRequest, data.studentMahs]);

  const handleConfirmDropout = async () => {
    if (!isAdminOrVip || !data.studentId) return;
    setProcessing(true);
    const adminName = user?.fullName || user?.username || 'Admin';
    const res = await confirmStudentDropout(data.studentId, adminName);
    setProcessing(false);
    if (res.success) {
      setDropoutConfirmed(true);
      window.dispatchEvent(new CustomEvent('students-updated'));
      await createNotification(
        `Admin ${adminName} đã xác nhận học sinh ${data.studentName} (#${data.studentMahs}, lớp ${data.className}) chuyển sang trạng thái Nghỉ bỏ học.`,
        [],
        data.className ? [data.className] : [],
        {
          type: 'student_dropout_confirmed',
          studentId: data.studentId,
          studentMahs: data.studentMahs,
          studentName: data.studentName,
          className: data.className,
          updatedBy: adminName
        }
      );
    } else {
      alert('Không thể xác nhận nghỉ bỏ học: ' + (res.error?.message || res.error || ''));
    }
  };

  if (!isOpen || !notification) return null;

  const formatTimestamp = (ts) => {
    if (!ts) return '';
    try {
      if (ts.toDate) return ts.toDate().toLocaleString('vi-VN');
      if (ts.toMillis) return new Date(ts.toMillis()).toLocaleString('vi-VN');
      return new Date(ts).toLocaleString('vi-VN');
    } catch {
      return '';
    }
  };

  const handleApprove = async () => {
    if (!isAdminOrVip || !livePending) return;
    setProcessing(true);
    const adminName = user?.fullName || user?.username || 'Admin';
    const finalReason = selectedReason || livePending.requestedReason || 'Việc riêng';
    const finalProof = livePending.proofImage || data.proofImage || null;

    const result = await approveAttendancePendingRequest({
      date: data.date,
      session: data.session,
      className: data.className,
      studentId: data.studentId,
      approvedStatus: livePending.requestedStatus || 'absent_p',
      approvedReason: finalReason,
      proofImage: finalProof,
      approvedBy: adminName
    });
    setProcessing(false);

    if (result.success) {
      const actionDesc =
        livePending.requestType === 'reason_to_sick'
          ? `chuyển lý do vắng (${livePending.currentReason || 'Việc riêng'} → ${finalReason})`
          : `duyệt phép (Không phép → Có phép - ${finalReason})`;

      await createNotification(
        `Admin ${adminName} đã duyệt phép thành công (${actionDesc}) cho học sinh ${data.studentName} lớp ${data.className}`,
        [],
        [data.className],
        {
          type: 'attendance_review_result',
          reviewOutcome: 'approved',
          recordId: data.recordId,
          studentName: data.studentName,
          className: data.className,
          status: 'absent_p',
          reason: finalReason,
          date: data.date,
          session: data.session,
          proofImage: finalProof,
          updatedBy: adminName
        }
      );

      setLivePending(null);
      setLiveResolvedState('approved_in_db');
      window.dispatchEvent(new CustomEvent('attendance-updated'));
    } else {
      alert('Phê duyệt thất bại: ' + result.error);
    }
  };

  const handleReject = async () => {
    if (!isAdminOrVip || !livePending) return;
    const reasonInput = window.prompt('Nhập lý do từ chối minh chứng (có thể để trống):', 'Minh chứng chưa phù hợp / chưa rõ ràng');
    if (reasonInput === null) return;

    setProcessing(true);
    const adminName = user?.fullName || user?.username || 'Admin';
    const finalRejectReason = reasonInput.trim() || 'Minh chứng chưa phù hợp';

    const result = await rejectAttendancePendingRequest({
      date: data.date,
      session: data.session,
      className: data.className,
      studentId: data.studentId,
      rejectedBy: adminName,
      rejectReason: finalRejectReason
    });
    setProcessing(false);

    if (result.success) {
      await createNotification(
        `Admin ${adminName} đã từ chối yêu cầu duyệt phép của học sinh ${data.studentName} lớp ${data.className}. Lý do: ${finalRejectReason}`,
        [],
        [data.className],
        {
          type: 'attendance_review_result',
          reviewOutcome: 'rejected',
          recordId: data.recordId,
          studentName: data.studentName,
          className: data.className,
          status: livePending.currentStatus || 'absent_kp',
          reason: finalRejectReason,
          date: data.date,
          session: data.session,
          proofImage: livePending.proofImage || data.proofImage || null,
          updatedBy: adminName
        }
      );

      setLivePending({ ...livePending, status: 'rejected', reviewedBy: adminName, rejectReason: finalRejectReason });
      setLiveResolvedState('rejected_in_db');
      window.dispatchEvent(new CustomEvent('attendance-updated'));
    } else {
      alert('Thao tác thất bại: ' + result.error);
    }
  };

  const handleOpenInAttendance = () => {
    const recordId = data.recordId;
    onClose();
    navigate('/attendance-search', recordId ? { state: { openRecordId: recordId } } : undefined);
  };

  const displayProof = livePending?.proofImage || data.proofImage;

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '520px' }}>
        <div className="modal-header">
          <h2 className="text-xl font-bold">Chi tiết thông báo</h2>
          <button className="icon-btn" onClick={onClose}>
            <X size={24} />
          </button>
        </div>

        <div className="modal-body">
          <Card>
            <CardBody>
              <div style={{ marginBottom: '16px' }}>
                <strong style={{ fontSize: '1.05rem', color: 'var(--text-primary)' }}>{notification.message}</strong>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Lúc: {formatTimestamp(notification.createdAt)}
                </div>
              </div>

              {isAttendance && (
                <div className="detail-info">
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Học sinh:</span>
                    <span className="font-medium text-dark">{data.studentName} - Lớp {data.className}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Calendar size={16} className="inline mr-1" /> Buổi nghỉ:</span>
                    <span className="font-medium text-dark">{data.session} - {data.date}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Info size={16} className="inline mr-1" /> Trạng thái / Yêu cầu:</span>
                    <span className={`font-medium ${data.status === 'absent_p' ? 'text-success' : 'text-danger'}`}>
                      {isPendingApproval
                        ? (data.requestType === 'reason_to_sick'
                            ? `Đề nghị đổi lý do (${data.currentReason || 'Việc riêng'} → ${data.requestedReason})`
                            : `Đề nghị duyệt phép (${data.requestedReason || data.reason || 'Có phép'})`)
                        : (data.status === 'absent_p' ? `Có phép (${data.reason || 'Việc riêng'})` : 'Không phép')}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Người gửi / cập nhật:</span>
                    <span className="font-medium text-dark">{data.updatedBy || 'Hệ thống'}</span>
                  </div>

                  {displayProof && (
                    <div className="mt-4 text-center">
                      <p className="font-medium text-dark mb-2">
                        <Camera size={16} className="inline mr-1" /> Ảnh minh chứng:
                      </p>
                      <ProofImagePreview url={displayProof} localPreview={null} labelText="Mở file minh chứng" />
                    </div>
                  )}

                  {isPendingApproval && (
                    <div className="mt-4">
                      {loadingStatus ? (
                        <div className="text-sm text-muted text-center py-2">Đang kiểm tra trạng thái yêu cầu...</div>
                      ) : livePending?.status === 'pending' ? (
                        isAdminOrVip ? (
                          <div className="p-3 rounded" style={{ background: 'rgba(245, 158, 11, 0.08)', border: '1px solid #f59e0b' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b45309', fontWeight: 700, marginBottom: '8px', fontSize: '0.9rem' }}>
                              <Clock size={15} /> Yêu cầu đang chờ Admin / VIP-Admin xử lý
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                              <span className="text-sm font-medium text-dark">Lý do khi duyệt:</span>
                              <select
                                className="input-select text-sm p-1"
                                style={{ width: 'auto', display: 'inline-block' }}
                                value={selectedReason}
                                onChange={(e) => setSelectedReason(e.target.value)}
                              >
                                {ABSENCE_REASONS.map((r) => (
                                  <option key={r.value} value={r.value}>{r.label}</option>
                                ))}
                              </select>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              <Button variant="primary" size="sm" onClick={handleApprove} disabled={processing}>
                                {processing ? 'Đang xử lý...' : (data.requestType === 'reason_to_sick' ? 'Đồng ý chuyển' : 'Đồng ý duyệt phép')}
                              </Button>
                              <Button variant="danger" size="sm" onClick={handleReject} disabled={processing}>
                                Từ chối
                              </Button>
                            </div>
                          </div>
                        ) : null
                      ) : liveResolvedState === 'approved_in_db' ? (
                        <div className="p-3 rounded text-sm font-medium" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <CheckCircle size={16} /> Yêu cầu này đã được Admin phê duyệt / xử lý.
                        </div>
                      ) : liveResolvedState === 'rejected_in_db' ? (
                        <div className="p-3 rounded text-sm font-medium" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <XCircle size={16} /> Yêu cầu này đã bị từ chối ({livePending?.rejectReason || 'Minh chứng chưa phù hợp'}).
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              {isClassAttendance && (
                <div className="detail-info">
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Lớp:</span>
                    <span className="font-medium text-dark">{data.className}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Calendar size={16} className="inline mr-1" /> Buổi:</span>
                    <span className="font-medium text-dark">{data.session} - {data.date}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Info size={16} className="inline mr-1" /> Sĩ số vắng:</span>
                    <span className="font-medium text-danger">{data.absentCount} học sinh</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Người điểm danh:</span>
                    <span className="font-medium text-dark">{data.updatedBy || 'Hệ thống'}</span>
                  </div>
                </div>
              )}

              {isExtraClassAbsence && (
                <div className="detail-info">
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Lớp chủ nhiệm:</span>
                    <span className="font-medium text-dark">{data.className}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Info size={16} className="inline mr-1" /> Môn ngoại khóa:</span>
                    <span className="font-semibold text-primary">{data.extraClassName}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Calendar size={16} className="inline mr-1" /> Ngày học:</span>
                    <span className="font-medium text-dark">{data.date}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Học sinh vắng:</span>
                    <span className="font-semibold text-danger">
                      {Array.isArray(data.absentStudents) ? data.absentStudents.join(', ') : data.absentStudents}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Người điểm danh:</span>
                    <span className="font-medium text-dark">{data.updatedBy || 'Giám thị'}</span>
                  </div>
                </div>
              )}

              {isViolation && (
                <div className="detail-info">
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Học sinh:</span>
                    <span className="font-medium text-dark">{data.studentName} - Lớp {data.className}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Calendar size={16} className="inline mr-1" /> Ngày vi phạm:</span>
                    <span className="font-medium text-dark">{data.date}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><Info size={16} className="inline mr-1" /> Vi phạm:</span>
                    <span className="font-medium text-danger">{data.violationName}</span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Người ghi nhận:</span>
                    <span className="font-medium text-dark">{data.createdBy || 'Hệ thống'}</span>
                  </div>
                </div>
              )}

              {isDropoutRequest && (
                <div className="detail-info">
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Học sinh:</span>
                    <span className="font-medium text-dark" style={dropoutConfirmed ? { textDecoration: 'line-through', opacity: 0.7 } : undefined}>
                      {data.studentName} (#{data.studentMahs}) - Lớp {data.className}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="text-muted"><User size={16} className="inline mr-1" /> Người đề nghị:</span>
                    <span className="font-medium text-dark">{data.requestedBy} ({data.requestedByRole || 'Giáo viên'})</span>
                  </div>
                  <div className="mt-3">
                    {dropoutConfirmed ? (
                      <div className="p-3 rounded text-sm font-medium" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle size={16} /> Học sinh này đã được xác nhận chuyển sang trạng thái Nghỉ bỏ học.
                      </div>
                    ) : isAdminOrVip ? (
                      <Button variant="danger" size="sm" onClick={handleConfirmDropout} disabled={processing}>
                        {processing ? 'Đang xử lý...' : 'Xác nhận Nghỉ bỏ học'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="modal-footer" style={{ gap: '8px', flexWrap: 'wrap' }}>
          {isDropoutRequest && (
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                navigate('/student-list');
              }}
            >
              Mở Danh sách học sinh
            </Button>
          )}
          {isAdminOrVip && isPendingApproval && (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                navigate('/leave-approval');
              }}
            >
              Mở trang Duyệt phép
            </Button>
          )}
          {isAttendance && data.recordId && (
            <Button variant="primary" onClick={handleOpenInAttendance}>
              <ExternalLink size={15} className="mr-1" /> Mở trang Chuyên cần
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} fullWidth={!isAttendance || !data.recordId}>
            Đóng
          </Button>
        </div>
      </div>
    </div>
  );
}
