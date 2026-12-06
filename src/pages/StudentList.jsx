import React, { useState, useEffect, useMemo } from 'react';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { fetchStudents, fetchClasses, deleteStudent, updateStudent, createNotification, isStudentDroppedOut } from '../lib/firebase';
import { UserCircle, Users, Edit, Trash2, X, Eye } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Input, Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { DayPicker } from '../components/ui/DatePicker';
import './StudentList.css';

export function StudentList() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  // Edit Modal State
  const [editingStudent, setEditingStudent] = useState(null);
  const [editForm, setEditForm] = useState({
    mahs: '', hoten: '', ngaysinh: '', gioitinh: '', khoi: '', tenlop: '', dantoc: '', lienhe: '', bantru: false, nghibohoc: false
  });
  
  const [filterGrade, setFilterGrade] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterBoarding, setFilterBoarding] = useState('all');
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  const isAdmin = user?.role?.includes('admin') || user?.role?.includes('vip-admin');
  const isGiaoVienOnly = user?.role?.includes('giaovien') && !isAdmin && !user?.role?.includes('giamthi');
  const teacherClass = user?.teacherClass;

  const loadData = async () => {
    try {
      const [stData, clData] = await Promise.all([
        fetchStudents(),
        fetchClasses()
      ]);
      setStudents(stData);
      setClasses(clData);
    } catch (err) {
      console.error('Error loading data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleStudentsUpdated = () => loadData();
    window.addEventListener('students-updated', handleStudentsUpdated);
    return () => window.removeEventListener('students-updated', handleStudentsUpdated);
  }, []);

  const uniqueGrades = [...new Set(classes.map(c => c.khoi))].sort();
  const gradeOptions = [
    { value: '', label: 'Tất cả khối' },
    ...uniqueGrades.sort((a, b) => Number(String(a).replace(/\D/g, '')) - Number(String(b).replace(/\D/g, ''))).map(g => ({ value: g, label: String(g).includes('Khối') ? g : `Khối ${g}` }))
  ];

  const classOptions = [
    { value: '', label: 'Tất cả lớp' },
    ...classes.filter(c => filterGrade ? String(c.khoi) === String(filterGrade) : true).map(c => ({ value: c.tenlop, label: c.tenlop }))
  ];

  const handleGradeChange = (e) => {
    const newGrade = e.target.value;
    setFilterGrade(newGrade);
    setFilterClass('');
  };

  // Filter students locally
  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      if (isGiaoVienOnly) {
        if (s.tenlop !== teacherClass) return false;
      } else {
        if (filterGrade && s.khoi !== filterGrade && !s.tenlop?.startsWith(filterGrade)) {
          // Fallback: If student doesn't have 'khoi' field, we guess from 'tenlop' prefix (e.g. 10A1 -> starts with 10)
          return false;
        }
        if (filterClass && s.tenlop !== filterClass) return false;
      }
      
      if (filterBoarding === 'yes' && !s.bantru) return false;
      if (filterBoarding === 'no' && s.bantru) return false;
      
      return true;
    });
  }, [students, filterGrade, filterClass, filterBoarding, isGiaoVienOnly, teacherClass]);

  const handleDelete = async (id) => {
    if (window.confirm('Bạn có chắc chắn muốn xoá học sinh này? Tất cả dữ liệu liên quan sẽ bị mất.')) {
      const res = await deleteStudent(id);
      if (res.success) {
        setStudents(students.filter(s => s.id !== id));
      } else {
        alert('Có lỗi xảy ra khi xoá học sinh.');
      }
    }
  };

  const openEditModal = (student) => {
    if (!isAdmin && isStudentDroppedOut(student)) return;
    setEditForm({
      mahs: student.mahs || '',
      hoten: student.hoten || '',
      ngaysinh: student.ngaysinh || '',
      gioitinh: student.gioitinh || '',
      khoi: student.khoi || '',
      tenlop: student.tenlop || '',
      dantoc: student.dantoc || student.diachi || '',
      lienhe: student.lienhe || '',
      bantru: student.bantru || false,
      nghibohoc: isStudentDroppedOut(student)
    });
    setEditingStudent(student);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;

    const wasDroppedOut = isStudentDroppedOut(editingStudent);

    // Giáo viên (hoặc tài khoản không phải Admin): nếu tích chọn "Nghỉ bỏ học" -> chỉ thông báo cho Admin chứ không xác nhận nghỉ bỏ học
    if (!isAdmin) {
      if (wasDroppedOut) {
        setEditingStudent(null);
        return;
      }

      const requesterName = user?.fullName || user?.username || 'Giáo viên';
      const roleLabel = user?.role?.includes('giamthi') ? 'Giám thị' : 'Giáo viên';
      let otherSaved = false;

      if (!isGiaoVienOnly) {
        if (!editForm.mahs || !editForm.hoten || !editForm.khoi || !editForm.tenlop) {
          alert('Vui lòng điền đủ các trường bắt buộc (*)');
          return;
        }
        const updateData = {
          mahs: editForm.mahs.toUpperCase().trim(),
          hoten: editForm.hoten.trim(),
          ngaysinh: editForm.ngaysinh,
          gioitinh: editForm.gioitinh,
          khoi: editForm.khoi,
          tenlop: editForm.tenlop,
          dantoc: editForm.dantoc,
          lienhe: editForm.lienhe,
          bantru: Boolean(editForm.bantru)
        };
        const res = await updateStudent(editingStudent.id, updateData);
        if (!res.success) {
          alert('Lỗi khi cập nhật thông tin: ' + (res.error?.message || res.error || ''));
          return;
        }
        setStudents(prev => prev.map(s => s.id === editingStudent.id ? { ...s, ...updateData } : s));
        otherSaved = true;
      }

      if (editForm.nghibohoc) {
        const pendingDropoutRequest = {
          status: 'pending',
          requestedBy: requesterName,
          requestedById: user?.id || '',
          requestedByRole: roleLabel,
          requestedAt: Date.now()
        };
        const reqRes = await updateStudent(editingStudent.id, { pendingDropoutRequest });
        if (reqRes.success) {
          setStudents(prev => prev.map(s => s.id === editingStudent.id ? { ...s, pendingDropoutRequest } : s));
          await createNotification(
            `${roleLabel} ${requesterName} đề nghị xác nhận học sinh ${editingStudent.hoten} (#${editingStudent.mahs}, lớp ${editingStudent.tenlop}) nghỉ bỏ học.`,
            ['admin', 'vip-admin'],
            [],
            {
              type: 'student_dropout_request',
              studentId: editingStudent.id,
              studentMahs: editingStudent.mahs,
              studentName: editingStudent.hoten,
              className: editingStudent.tenlop,
              requestedBy: requesterName,
              requestedByRole: roleLabel
            }
          );
          setEditingStudent(null);
          alert('Đã gửi thông báo đề nghị xác nhận Nghỉ bỏ học cho Admin! Trạng thái học sinh sẽ được giữ nguyên cho đến khi Admin xác nhận.');
          return;
        } else {
          alert('Không thể gửi đề nghị cho Admin: ' + (reqRes.error?.message || reqRes.error || ''));
          return;
        }
      }

      if (otherSaved) {
        setEditingStudent(null);
        alert('Cập nhật thông tin học sinh thành công!');
      } else {
        setEditingStudent(null);
      }
      return;
    }

    // Tài khoản Admin / VIP-Admin: cập nhật trực tiếp bao gồm trạng thái Nghỉ bỏ học
    if (!editForm.mahs || !editForm.hoten || !editForm.khoi || !editForm.tenlop) {
      alert('Vui lòng điền đủ các trường bắt buộc (*)');
      return;
    }

    const confirmedDropout = Boolean(editForm.nghibohoc);
    const updateData = {
      mahs: editForm.mahs.toUpperCase().trim(),
      hoten: editForm.hoten.trim(),
      ngaysinh: editForm.ngaysinh,
      gioitinh: editForm.gioitinh,
      khoi: editForm.khoi,
      tenlop: editForm.tenlop,
      dantoc: editForm.dantoc,
      lienhe: editForm.lienhe,
      bantru: Boolean(editForm.bantru),
      nghibohoc: confirmedDropout,
      trangthai: confirmedDropout ? 'Nghỉ bỏ học' : 'Đang học',
      pendingDropoutRequest: null
    };

    const res = await updateStudent(editingStudent.id, updateData);
    if (res.success) {
      setStudents(students.map(s => s.id === editingStudent.id ? { ...s, ...updateData } : s));
      setEditingStudent(null);
      alert(confirmedDropout ? 'Đã chuyển học sinh sang trạng thái Nghỉ bỏ học!' : 'Cập nhật thông tin học sinh thành công!');
    } else {
      alert('Lỗi khi cập nhật thông tin: ' + (res.error?.message || res.error || ''));
    }
  };

  return (
    <>
      <Header title="Danh sách Học sinh" />
      <div className="student-list-content">
        <div className="student-list-toolbar" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div className="student-list-count" style={{ width: '100%', marginBottom: '4px' }}>
            <Users size={16} color="var(--primary-color)" />
            <span className="font-semibold">{filteredStudents.length} học sinh</span>
          </div>
          
          <div style={{ display: 'flex', gap: '10px', width: '100%', flexWrap: 'wrap' }}>
            {!isGiaoVienOnly && (
              <>
                <Select
                  value={filterGrade}
                  onChange={handleGradeChange}
                  options={gradeOptions}
                  className="filter-select"
                />
                <Select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  options={classOptions}
                  className="filter-select"
                />
              </>
            )}
            <Select
              value={filterBoarding}
              onChange={(e) => setFilterBoarding(e.target.value)}
              options={[
                { value: 'all', label: 'Tất cả (Bán trú & Không)' },
                { value: 'yes', label: 'Bán trú' },
                { value: 'no', label: 'Không bán trú' }
              ]}
              className="filter-select"
            />
            {isGiaoVienOnly && (
              <div className="text-primary font-medium flex items-center">
                Lớp chủ nhiệm: {teacherClass || 'Chưa phân công'}
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <p className="text-muted text-center mt-4">Đang tải...</p>
        ) : filteredStudents.length === 0 ? (
          <p className="text-muted text-center mt-4">Không có học sinh.</p>
        ) : (
          <div className="student-list-items">
            {filteredStudents.map((s, idx) => {
              const droppedOut = isStudentDroppedOut(s);
              const pendingDropout = !droppedOut && s.pendingDropoutRequest?.status === 'pending';
              return (
              <Card key={s.id} className="student-list-row" style={droppedOut ? { opacity: 0.7 } : undefined}>
                <CardBody className="flex-row gap-3">
                  <div className="student-list-idx">{idx + 1}</div>
                  <div className="avatar-circle small">
                    <UserCircle size={20} color={droppedOut ? '#9ca3af' : 'var(--primary-color)'} />
                  </div>
                  <div className="flex-1">
                    <div className="student-list-name">
                      <span style={droppedOut ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>
                        {s.hoten}
                      </span>
                      <span className="class-badge">{s.tenlop}</span>
                      {s.bantru && !droppedOut && <span className="class-badge" style={{backgroundColor: '#e3f2fd', color: '#1976d2', marginLeft: '4px'}}>Bán trú</span>}
                      {droppedOut && (
                        <span className="class-badge" style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', marginLeft: '4px' }}>
                          Nghỉ bỏ học
                        </span>
                      )}
                      {pendingDropout && (
                        <span className="class-badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#b45309', marginLeft: '4px' }}>
                          Chờ Admin xác nhận nghỉ bỏ học
                        </span>
                      )}
                    </div>
                    <div className="text-muted text-xs" style={droppedOut ? { textDecoration: 'line-through' } : undefined}>{s.mahs}</div>
                  </div>
                  <div className="student-actions">
                    {(isAdmin || !droppedOut) && (
                      <button className="action-btn edit-btn" onClick={() => openEditModal(s)} title={isGiaoVienOnly ? 'Xem / Đề nghị nghỉ bỏ học' : 'Sửa thông tin'}>
                        {isGiaoVienOnly ? <Eye size={16} /> : <Edit size={16} />}
                      </button>
                    )}
                    {isAdmin && (
                      <button className="action-btn delete-btn" onClick={() => handleDelete(s.id)}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </CardBody>
              </Card>
              );
            })}
          </div>
        )}
      </div>

      {editingStudent && (
        <div className="modal-overlay" onClick={() => setEditingStudent(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{isGiaoVienOnly ? 'Chi Tiết Thông Tin Học Sinh' : 'Sửa Thông Tin Học Sinh'}</h3>
              <button className="close-btn" onClick={() => setEditingStudent(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="modal-body">
              <div className="form-grid-2">
                <Input 
                  label="MÃ HỌC SINH *" 
                  value={editForm.mahs} 
                  onChange={e => setEditForm({...editForm, mahs: e.target.value})} 
                  disabled={isGiaoVienOnly}
                />
                <Input 
                  label="HỌ VÀ TÊN *" 
                  value={editForm.hoten} 
                  onChange={e => setEditForm({...editForm, hoten: e.target.value})} 
                  disabled={isGiaoVienOnly}
                />
                <div className="input-group full-width">
                  <label className="input-label">NGÀY SINH</label>
                  {isGiaoVienOnly ? (
                    <div style={{ pointerEvents: 'none' }}>
                      <DayPicker 
                        value={editForm.ngaysinh} 
                        onChange={v => {}} 
                      />
                    </div>
                  ) : (
                    <DayPicker 
                      value={editForm.ngaysinh} 
                      onChange={v => setEditForm({...editForm, ngaysinh: v})} 
                    />
                  )}
                </div>
                <Select
                  label="GIỚI TÍNH"
                  value={editForm.gioitinh}
                  onChange={e => setEditForm({...editForm, gioitinh: e.target.value})}
                  options={[
                    { value: '', label: '-- Chọn --' },
                    { value: 'Nam', label: 'Nam' },
                    { value: 'Nữ', label: 'Nữ' }
                  ]}
                  disabled={isGiaoVienOnly}
                />
                <Select
                  label="KHỐI *"
                  value={editForm.khoi}
                  onChange={e => setEditForm({...editForm, khoi: e.target.value, tenlop: ''})}
                  options={gradeOptions}
                  disabled={isGiaoVienOnly}
                />
                <Select
                  label="LỚP *"
                  value={editForm.tenlop}
                  onChange={e => setEditForm({...editForm, tenlop: e.target.value})}
                  options={[
                    { value: '', label: '-- Chọn lớp --' },
                    ...classes.filter(c => String(c.khoi) === String(editForm.khoi)).map(c => ({ value: c.tenlop, label: c.tenlop }))
                  ]}
                  disabled={isGiaoVienOnly}
                />
                
                <Input 
                  label="DÂN TỘC"
                  value={editForm.dantoc}
                  onChange={e => setEditForm({...editForm, dantoc: e.target.value})}
                  disabled={isGiaoVienOnly}
                />
                
                <Input 
                  label="LIÊN HỆ PHỤ HUYNH"
                  value={editForm.lienhe}
                  onChange={e => setEditForm({...editForm, lienhe: e.target.value})}
                  disabled={isGiaoVienOnly}
                />
              </div>

              <div className="form-group full-width mt-4" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="checkbox" 
                    id="editBantru"
                    checked={editForm.bantru || false}
                    onChange={e => setEditForm({...editForm, bantru: e.target.checked})}
                    style={{ width: '18px', height: '18px', cursor: isGiaoVienOnly ? 'default' : 'pointer' }}
                    disabled={isGiaoVienOnly}
                  />
                  <label htmlFor="editBantru" style={{ cursor: isGiaoVienOnly ? 'default' : 'pointer', margin: 0, fontWeight: 'bold' }}>
                    Học sinh Bán trú
                  </label>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '10px 12px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.06)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="checkbox"
                      id="editNghibohoc"
                      checked={editForm.nghibohoc || false}
                      onChange={e => setEditForm({ ...editForm, nghibohoc: e.target.checked })}
                      style={{ width: '18px', height: '18px', cursor: (!isAdmin && isStudentDroppedOut(editingStudent)) ? 'default' : 'pointer' }}
                      disabled={!isAdmin && isStudentDroppedOut(editingStudent)}
                    />
                    <label htmlFor="editNghibohoc" style={{ cursor: (!isAdmin && isStudentDroppedOut(editingStudent)) ? 'default' : 'pointer', margin: 0, fontWeight: 'bold', color: '#dc2626' }}>
                      Nghỉ bỏ học
                    </label>
                  </div>
                  {!isAdmin && !isStudentDroppedOut(editingStudent) && (
                    <span className="text-xs text-muted">
                      Khi giáo viên tích chọn "Nghỉ bỏ học" và bấm Lưu Thay Đổi, hệ thống sẽ gửi thông báo cho Admin xem xét xác nhận (chưa chuyển trạng thái ngay).
                    </span>
                  )}
                  {editingStudent.pendingDropoutRequest?.status === 'pending' && !isStudentDroppedOut(editingStudent) && (
                    <span className="text-xs font-medium" style={{ color: '#b45309' }}>
                      {editingStudent.pendingDropoutRequest.requestedByRole || 'Giáo viên'} {editingStudent.pendingDropoutRequest.requestedBy} đã gửi đề nghị xác nhận Nghỉ bỏ học.
                      {isAdmin ? ' Tích chọn ô trên và bấm Lưu Thay Đổi để xác nhận.' : ''}
                    </span>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <Button variant="outline" type="button" onClick={() => setEditingStudent(null)}>{isGiaoVienOnly && !editForm.nghibohoc ? 'Đóng' : 'Huỷ'}</Button>
                {(!isGiaoVienOnly || (editForm.nghibohoc && !isStudentDroppedOut(editingStudent))) && (
                  <Button type="submit">Lưu Thay Đổi</Button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
